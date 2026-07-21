package ru.ildar.schoolpoint.gamification.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.gamification.dto.RuleConfigDTO;
import ru.ildar.schoolpoint.gamification.entity.GamificationRuleEntity;
import ru.ildar.schoolpoint.gamification.repository.GamificationRuleRepository;
import ru.ildar.schoolpoint.gamification.rule.GamificationRuleConfig;
import ru.ildar.schoolpoint.gamification.rule.RuleType;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class GamificationRuleService {

    private final GamificationRuleRepository gamificationRuleRepository;
    private final ObjectMapper objectMapper;

    @Cacheable(value = "gamificationRules", key = "'all'")
    @Transactional(readOnly = true)
    public List<GamificationRuleEntity> findAllActiveRules() {
        return gamificationRuleRepository.findByActiveTrueOrderByPriorityDesc();
    }

    @Cacheable(value = "gamificationRules", key = "'type:' + #ruleType")
    @Transactional(readOnly = true)
    public List<GamificationRuleEntity> findActiveRulesByType(RuleType ruleType) {
        return gamificationRuleRepository.findByActiveTrueAndRuleTypeOrderByPriorityDesc(ruleType);
    }

    @Cacheable(value = "gamificationRules", key = "'code:' + #code")
    @Transactional(readOnly = true)
    public GamificationRuleEntity findByCode(String code) {
        return gamificationRuleRepository.findByCode(code);
    }

    public Map<String, GamificationRuleConfig> getRuleConfigsByRewardCode(String rewardCode) {
        GamificationRuleEntity rule = findByCode(rewardCode);
        if (rule == null) {
            return new HashMap<>();
        }
        
        GamificationRuleConfig config = parseRuleConfig(rule.getRuleConfig(), rule.getRuleType());
        Map<String, GamificationRuleConfig> configs = new HashMap<>();
        configs.put(rewardCode, config);
        return configs;
    }

    public Map<String, GamificationRuleConfig> getRuleConfigsByType(RuleType ruleType) {
        List<GamificationRuleEntity> rules = findActiveRulesByType(ruleType);
        Map<String, GamificationRuleConfig> configs = new HashMap<>();
        
        for (GamificationRuleEntity rule : rules) {
            try {
                GamificationRuleConfig config = parseRuleConfig(rule.getRuleConfig(), rule.getRuleType());
                configs.put(rule.getCode(), config);
            } catch (Exception e) {
                log.error("Failed to parse rule config for rule: {}", rule.getCode(), e);
            }
        }
        
        return configs;
    }

    public Map<String, GamificationRuleConfig> getRuleConfigsByRewardType(ru.ildar.schoolpoint.gamification.reward.RewardType rewardType) {
        List<GamificationRuleEntity> allRules = findAllActiveRules();
        Map<String, GamificationRuleConfig> configs = new HashMap<>();
        
        for (GamificationRuleEntity rule : allRules) {
            if (rule.getReward() != null && rule.getReward().getRewardType() == rewardType) {
                try {
                    GamificationRuleConfig config = parseRuleConfig(rule.getRuleConfig(), rule.getRuleType());
                    configs.put(rule.getCode(), config);
                } catch (Exception e) {
                    log.error("Failed to parse rule config for rule: {}", rule.getCode(), e);
                }
            }
        }
        
        return configs;
    }

    public GamificationRuleConfig parseRuleConfig(String jsonConfig, RuleType ruleType) {
        try {
            RuleConfigDTO dto = objectMapper.readValue(jsonConfig, RuleConfigDTO.class);
            return new GamificationRuleConfig(
                    ruleType,
                    dto.threshold() != null ? dto.threshold() : 0L,
                    dto.operator(),
                    dto.metadata()
            );
        } catch (JsonProcessingException e) {
            log.error("Failed to parse rule config: {}", jsonConfig, e);
            throw new IllegalArgumentException("Invalid rule config JSON", e);
        }
    }

    public void validateRuleConfig(String jsonConfig, RuleType ruleType) {
        try {
            RuleConfigDTO dto = objectMapper.readValue(jsonConfig, RuleConfigDTO.class);
            
            if (dto.threshold() == null || dto.threshold() < 0) {
                throw new IllegalArgumentException("Threshold must be a non-negative number");
            }
            
            if (!isValidOperator(dto.operator())) {
                throw new IllegalArgumentException("Invalid operator: " + dto.operator());
            }
            
            if (!isValidRuleTypeForConfig(ruleType, dto)) {
                throw new IllegalArgumentException("Invalid rule type for config: " + ruleType);
            }
            
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Invalid JSON config", e);
        }
    }

    private boolean isValidOperator(String operator) {
        return operator != null && (operator.equals(">=") || operator.equals(">") 
                || operator.equals("<=") || operator.equals("<") 
                || operator.equals("==") || operator.equals("!="));
    }

    private boolean isValidRuleTypeForConfig(RuleType ruleType, RuleConfigDTO dto) {
        return switch (ruleType) {
            case CORRECT_ANSWERS, TOTAL_XP, SOLVED_QUESTIONS, STREAK_DAYS -> dto.threshold() != null;
            case LEVEL_REACHED -> dto.threshold() != null && dto.threshold() >= 1;
        };
    }
}
