package ru.ildar.schoolpoint.gamification.engine;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import ru.ildar.schoolpoint.gamification.dto.StudentGamificationContext;
import ru.ildar.schoolpoint.gamification.event.LevelUpEvent;
import ru.ildar.schoolpoint.gamification.event.XPChangedEvent;
import ru.ildar.schoolpoint.question.event.QuestionSolvedEvent;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;
import ru.ildar.schoolpoint.gamification.entity.GamificationRewardEntity;
import ru.ildar.schoolpoint.gamification.entity.StudentRewardEntity;
import ru.ildar.schoolpoint.gamification.rule.GamificationRuleConfig;
import ru.ildar.schoolpoint.gamification.rule.RuleHandler;
import ru.ildar.schoolpoint.gamification.reward.RewardAssignmentResult;
import ru.ildar.schoolpoint.gamification.reward.RewardType;
import ru.ildar.schoolpoint.gamification.service.GamificationRuleService;
import ru.ildar.schoolpoint.gamification.service.GamificationStatsService;
import ru.ildar.schoolpoint.gamification.repository.GamificationRewardRepository;
import ru.ildar.schoolpoint.gamification.repository.StudentRewardRepository;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import ru.ildar.schoolpoint.audit.annotation.AuditExempt;

@AuditExempt(reason = "Internal gamification mechanics, emits domain events")
@Slf4j
@Service
@RequiredArgsConstructor
public class GamificationEngineService {

    private final GamificationStatsService gamificationStatsService;
    private final GamificationRuleService gamificationRuleService;
    private final List<RuleHandler> ruleHandlers;
    private final StudentProfileRepository studentProfileRepository;
    
    // Unified repositories
    private final GamificationRewardRepository gamificationRewardRepository;
    private final StudentRewardRepository studentRewardRepository;

    @Transactional
    public List<RewardAssignmentResult> process(StudentProfileEntity studentProfile) {
        log.debug("Processing gamification for student {}", studentProfile.getId());
        
        StudentGamificationContext context = gamificationStatsService.buildContext(studentProfile);
        
        List<RewardAssignmentResult> results = new ArrayList<>();
        
        results.addAll(processRewards(studentProfile, context, RewardType.ACHIEVEMENT));
        results.addAll(processRewards(studentProfile, context, RewardType.TITLE));
        
        log.debug("Gamification processing completed for student {}, {} rewards assigned", 
                studentProfile.getId(), results.stream().filter(RewardAssignmentResult::assigned).count());
        
        return results;
    }

    private List<RewardAssignmentResult> processRewards(StudentProfileEntity studentProfile, StudentGamificationContext context, RewardType rewardType) {
        List<GamificationRewardEntity> activeRewards = gamificationRewardRepository
                .findByRewardTypeAndActiveTrueOrderByPriorityDesc(rewardType);
        Map<String, GamificationRewardEntity> activeRewardsMap = activeRewards.stream()
                .collect(Collectors.toMap(GamificationRewardEntity::getCode, r -> r));

        Set<String> studentRewardCodes = studentRewardRepository
                .findRewardCodesByStudentProfileId(studentProfile.getId());

        Map<String, GamificationRuleConfig> rules = gamificationRuleService.getRuleConfigsByRewardType(rewardType);
        
        List<RewardAssignmentResult> results = new ArrayList<>();

        if (rewardType == RewardType.TITLE) {
            return processTitles(studentProfile, context, activeRewardsMap, studentRewardCodes, rules, results);
        }

        for (Map.Entry<String, GamificationRuleConfig> entry : rules.entrySet()) {
            String rewardCode = entry.getKey();
            GamificationRuleConfig config = entry.getValue();

            if (studentRewardCodes.contains(rewardCode)) {
                results.add(RewardAssignmentResult.notAssigned(rewardCode, rewardType));
                continue;
            }

            GamificationRewardEntity reward = activeRewardsMap.get(rewardCode);
            if (reward == null) {
                log.debug("Reward with code {} not found, skipping", rewardCode);
                results.add(RewardAssignmentResult.notAssigned(rewardCode, rewardType));
                continue;
            }

            RuleHandler handler = findHandler(config.ruleType());
            if (handler != null && handler.evaluate(context, config)) {
                LocalDateTime assignedAt = assignReward(studentProfile, reward);
                results.add(RewardAssignmentResult.assigned(rewardCode, rewardType, assignedAt));
                log.info("Reward {} ({}) awarded to student {}", rewardCode, rewardType, studentProfile.getId());
            } else {
                results.add(RewardAssignmentResult.notAssigned(rewardCode, rewardType));
            }
        }

        return results;
    }

    private List<RewardAssignmentResult> processTitles(StudentProfileEntity studentProfile, StudentGamificationContext context,
                                                       Map<String, GamificationRewardEntity> activeRewardsMap,
                                                       Set<String> studentRewardCodes,
                                                       Map<String, GamificationRuleConfig> rules,
                                                       List<RewardAssignmentResult> results) {
        GamificationRewardEntity bestReward = null;
        int bestPriority = Integer.MIN_VALUE;

        for (Map.Entry<String, GamificationRuleConfig> entry : rules.entrySet()) {
            String rewardCode = entry.getKey();
            GamificationRuleConfig config = entry.getValue();

            GamificationRewardEntity reward = activeRewardsMap.get(rewardCode);
            if (reward == null) {
                log.debug("Reward with code {} not found, skipping", rewardCode);
                results.add(RewardAssignmentResult.notAssigned(rewardCode, RewardType.TITLE));
                continue;
            }

            RuleHandler handler = findHandler(config.ruleType());
            if (handler != null && handler.evaluate(context, config)) {
                if (reward.getPriority() > bestPriority) {
                    bestReward = reward;
                    bestPriority = reward.getPriority();
                }
            }
        }

        if (bestReward != null) {
            if (!studentRewardCodes.contains(bestReward.getCode())) {
                boolean alreadyExists = studentRewardRepository
                        .existsByStudentProfileIdAndReward(studentProfile.getId(), bestReward);
                if (!alreadyExists) {
                    LocalDateTime assignedAt = assignReward(studentProfile, bestReward);
                    results.add(RewardAssignmentResult.assigned(bestReward.getCode(), RewardType.TITLE, assignedAt));
                    log.info("Title {} earned by student {}", bestReward.getCode(), studentProfile.getId());
                } else {
                    results.add(RewardAssignmentResult.notAssigned(bestReward.getCode(), RewardType.TITLE));
                    log.debug("Title {} already in history for student {}", bestReward.getCode(), studentProfile.getId());
                }
            } else {
                results.add(RewardAssignmentResult.notAssigned(bestReward.getCode(), RewardType.TITLE));
                log.debug("Title {} already earned by student {}", bestReward.getCode(), studentProfile.getId());
            }
        }

        return results;
    }

    @Transactional
    private LocalDateTime assignReward(StudentProfileEntity studentProfile, GamificationRewardEntity reward) {
        StudentRewardEntity studentReward = new StudentRewardEntity();
        studentReward.setStudentProfile(studentProfile);
        studentReward.setReward(reward);
        studentReward.setEarnedAt(LocalDateTime.now());

        studentRewardRepository.save(studentReward);
        
        return LocalDateTime.now();
    }

    private RuleHandler findHandler(ru.ildar.schoolpoint.gamification.rule.RuleType ruleType) {
        return ruleHandlers.stream()
                .filter(handler -> handler.supports(ruleType))
                .findFirst()
                .orElse(null);
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleQuestionSolvedEvent(QuestionSolvedEvent event) {
        log.debug("Received QuestionSolvedEvent for student {}", event.studentProfileId());
        
        if (event.correct() && event.earnedPoints() > 0) {
            studentProfileRepository.findById(event.studentProfileId()).ifPresent(studentProfile -> {
                try {
                    process(studentProfile);
                    log.info("Gamification processing completed for student {} after question solved", 
                            studentProfile.getId());
                } catch (Exception e) {
                    log.error("Failed to process gamification for student {} after question solved", 
                            studentProfile.getId(), e);
                }
            });
        }
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleXPChangedEvent(XPChangedEvent event) {
        log.debug("Received XPChangedEvent for student {}, delta: {}", event.studentProfileId(), event.deltaXP());
        
        studentProfileRepository.findById(event.studentProfileId()).ifPresent(studentProfile -> {
            try {
                process(studentProfile);
                log.info("Gamification processing completed for student {} after XP change", 
                        studentProfile.getId());
            } catch (Exception e) {
                log.error("Failed to process gamification for student {} after XP change", 
                        studentProfile.getId(), e);
            }
        });
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleLevelUpEvent(LevelUpEvent event) {
        log.debug("Received LevelUpEvent for student {}, level: {} -> {}", 
                event.studentProfileId(), event.previousLevel(), event.newLevel());
        
        studentProfileRepository.findById(event.studentProfileId()).ifPresent(studentProfile -> {
            try {
                process(studentProfile);
                log.info("Gamification processing completed for student {} after level up", 
                        studentProfile.getId());
            } catch (Exception e) {
                log.error("Failed to process gamification for student {} after level up", 
                        studentProfile.getId(), e);
            }
        });
    }
}
