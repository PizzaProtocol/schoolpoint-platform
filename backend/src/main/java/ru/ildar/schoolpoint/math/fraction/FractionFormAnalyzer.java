package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryOperator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Evaluator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationException;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Rational;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryOperator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;

import java.math.BigInteger;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.logging.Logger;

/**
 * Оркестратор анализа форм дробей (H4/H5/H6/J1/J2/J3/J5/J6/K1-K4).
 * 
 * <p>Один изолированный ResourceGuard на весь анализ ответа (J2/H2).
 * Обход AST visitor'ом, поиск всех standalone fraction nodes.
 * 
 * <p>D1: При неудаче извлечения — ExtractionResult.Failed, никаких фейковых данных.
 * <p>D2/F1: ExtractedFraction содержит готовый normalizedValue; Evaluator НЕ вызывается повторно.
 * <p>D3: Внешний знак полностью в signInfo; не применяется дважды.
 * <p>D4: visitUnknown даёт явный результат «не анализируется».
 * <p>D5/F1: tryExtract возвращает ExtractionResult с причиной; BUDGET_EXHAUSTED из EvaluationException
 *     маппится в CompoundEvaluationStatus.BUDGET_EXHAUSTED. Fast-fail по getRemainingBudget() == 0
 *     — только оптимизация, не замена обработке исключения.
 */
public final class FractionFormAnalyzer {
    
    private static final Logger LOG = Logger.getLogger(FractionFormAnalyzer.class.getName());
    
    private FractionFormAnalyzer() {}
    
    /**
     * Анализирует всё дерево AST, находя все standalone-дробь.
     * 
     * @param root корневой узел AST
     * @return список результатов анализа (Simple + Compound)
     */
    public static List<FractionAnalysisResult> analyze(AstNode root) {
        return analyze(root, new ResourceGuard());
    }
    
    /**
     * Анализирует всё дерево AST, находя все standalone-дробь, используя переданный ResourceGuard.
     * 
     * @param root корневой узел AST
     * @param guard ResourceGuard для контроля бюджета (используется во всех операциях анализа без создания дополнительного бюджета)
     * @return список результатов анализа (Simple + Compound)
     * @throws IllegalArgumentException если root или guard равны null
     */
    public static List<FractionAnalysisResult> analyze(AstNode root, ResourceGuard guard) {
        if (root == null) return List.of();
        if (guard == null) throw new IllegalArgumentException("ResourceGuard cannot be null");
        
        List<FractionAnalysisResult> results = new ArrayList<>();
        
        // Visitor для поиска всех standalone-дробей
        FindFractionsVisitor finder = new FindFractionsVisitor(results, guard);
        finder.visit(root);
        
        return results;
    }
    
    /**
     * Результат анализа одной дроби (Simple или Compound).
     */
    public sealed interface FractionAnalysisResult 
        permits SimpleFractionAnalysisResult, CompoundFractionAnalysisResult, NotAnalyzedFractionResult {
        
    }
    
    /**
     * Результат анализа SIMPLE дроби.
     */
    public record SimpleFractionAnalysisResult(
        SimpleFractionAnalysis analysis,
        AstNode sourceNode
    ) implements FractionAnalysisResult {}
    
    /**
     * Результат анализа COMPOUND дроби.
     */
    public record CompoundFractionAnalysisResult(
        CompoundFractionAnalysis analysis,
        AstNode sourceNode
    ) implements FractionAnalysisResult {}
    
    /**
     * D4: Результат для узлов, которые не были проанализированы (неизвестный тип и т.д.)
     */
    public record NotAnalyzedFractionResult(
        AstNode sourceNode,
        String reason
    ) implements FractionAnalysisResult {}
    
    /**
     * Visitor для поиска всех standalone-дробей в AST.
     */
    private static class FindFractionsVisitor extends AstNodeVisitorImpl<Void> {
        private final List<FractionAnalysisResult> results;
        private final ResourceGuard guard;
        
        public FindFractionsVisitor(List<FractionAnalysisResult> results, ResourceGuard guard) {
            this.results = results;
            this.guard = guard;
        }
        
        @Override
        public Void visit(AstNode node) {
            if (node == null) return null;
            
            // Сначала проверяем, является ли текущий узел standalone-дробью
            if (StandaloneFractionClassifier.isStandaloneFraction(node)) {
                processFraction(node);
                // Не продолжаем обход внутрь — standalone-дробь атомарна для анализа
                return null;
            }
            
            // Иначе обходим детей рекурсивно
            return super.visit(node);
        }
        
        @Override
        public Void visitNumberNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.NumberNode node) {
            return null;
        }
        
        @Override
        public Void visitFracNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.FracNode node) {
            return visitChildren(node);
        }
        
        @Override
        public Void visitChainNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainNode node) {
            if (isAcceptableChainFraction(node)) {
                processFraction(node);
                return null;
            }
            for (ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode operand : node.getOperands()) {
                visit(operand);
            }
            return null;
        }
        
        @Override
        public Void visitBinaryNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryNode node) {
            visit(node.getLeft());
            visit(node.getRight());
            return null;
        }
        
        @Override
        public Void visitUnaryNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryNode node) {
            visit(node.getOperand());
            return null;
        }
        
        @Override
        public Void visitParenthesesNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode node) {
            visit(node.getInner());
            return null;
        }
        
        @Override
        public Void visitPowerNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.PowerNode node) {
            visitChildren(node);
            return null;
        }
        
        @Override
        public Void visitRootNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.RootNode node) {
            visitChildren(node);
            return null;
        }
        
        @Override
        public Void visitAbsNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.AbsNode node) {
            visitChildren(node);
            return null;
        }
        
        @Override
        public Void visitPercentNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.PercentNode node) {
            visitChildren(node);
            return null;
        }
        
        @Override
        public Void visitImplicitMultiply(AstNode node) {
            // IMPLICIT_MULTIPLY — известный тип, не анализируется как дробь.
            // Не добавляем NotAnalyzedFractionResult, просто возвращаем null.
            return null;
        }
        
        @Override
        public Void visitUnknown(AstNode node) {
            // D4: явный fallback — не молча пропускаем
            // Добавляем явный результат «не анализируется» для реально неизвестных типов
            String reason = "Unknown AST node type: " + node.getType() + " (" + node.getClass().getName() + ")";
            LOG.warning("FindFractionsVisitor: " + reason + " — node will not be analyzed");
            results.add(new NotAnalyzedFractionResult(node, reason));
            return null;
        }
        
        @Override
        public Void defaultResult() {
            // Значение по умолчанию для известных типов, не переопределённых в этом visitor'е.
            // Для неизвестных типов вызывается visitUnknown (D4).
            return null;
        }
        
        private Void visitChildren(AstNode node) {
            if (node instanceof ru.ildar.schoolpoint.assessment.application.validation.expression.math.PowerNode p) {
                visit(p.getBase());
                visit(p.getExponent());
            } else if (node instanceof ru.ildar.schoolpoint.assessment.application.validation.expression.math.RootNode r) {
                visit(r.getRadicand());
                visit(r.getIndex());
            } else if (node instanceof ru.ildar.schoolpoint.assessment.application.validation.expression.math.AbsNode a) {
                visit(a.getOperand());
            } else if (node instanceof ru.ildar.schoolpoint.assessment.application.validation.expression.math.PercentNode p) {
                if (p.getLeft() != null) visit(p.getLeft());
                if (p.getRight() != null) visit(p.getRight());
            }
            return null;
        }
        
        private boolean isAcceptableChainFraction(ChainNode chain) {
            List<ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainOperator> ops = chain.getOperators();
            List<ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode> operands = chain.getOperands();
            
            if (operands.size() != 2 || ops.size() != 1) {
                return false;
            }
            
            ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainOperator op = ops.get(0);
            return op.operator() == BinaryOperator.DIVIDE;
        }
        
        private void processFraction(AstNode node) {
            // D5/F1: fast-fail оптимизация — если бюджет уже 0, не тратим время на попытку
            // Но основной статус определяется через EvaluationException (через ExtractionResult)
            boolean budgetExhaustedFastFail = guard.getRemainingBudget() == 0;
            
            var classification = StandaloneFractionClassifier.classifySimpleOrCompound(node);
            
            // COMPOUND с исчерпанным бюджетом (fast-fail) — сразу BUDGET_EXHAUSTED
            if (classification == StandaloneFractionClassifier.Classification.COMPOUND && budgetExhaustedFastFail) {
                results.add(new CompoundFractionAnalysisResult(
                    CompoundFractionAnalysis.budgetExhausted(), node));
                return;
            }
            
            // SIMPLE всегда анализируем (не тратят бюджет)
            if (classification == StandaloneFractionClassifier.Classification.SIMPLE) {
                ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, guard);
                if (!extracted.isSuccess()) {
                    // D1: НЕ фабрикуем фейковые данные. Просто не добавляем результат.
                    LOG.fine("SIMPLE fraction extraction failed for node: " + node + ", reason: " + 
                        extracted.getErrorCode().orElse(null));
                    return;
                }
                
                ExtractedFraction ef = extracted.getExtracted().orElseThrow();
                SimpleFractionAnalysis analysis = new SimpleFractionAnalysis(
                    ef.rawFraction(), ef.originalForm());
                results.add(new SimpleFractionAnalysisResult(analysis, node));
                return;
            }
            
            // COMPOUND с доступным бюджетом
            ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, guard);
            if (!extracted.isSuccess()) {
                // D5/F1: Используем errorCode из ExtractionResult для точного маппинга
                EvaluationErrorCode errorCode = extracted.getErrorCode()
                    .orElse(EvaluationErrorCode.EVALUATION_ERROR);
                CompoundFractionAnalysis analysis = mapEvaluationErrorCode(errorCode);
                results.add(new CompoundFractionAnalysisResult(analysis, node));
                return;
            }
            
            ExtractedFraction ef = extracted.getExtracted().orElseThrow();
            
            // D2/F1: ExtractedFraction уже содержит normalizedValue (через RawFraction).
            // D3: Внешний знак полностью в ef.signInfo().
            // НЕ вызываем Evaluator повторно — используем готовый normalizedValue
            Rational value = ef.rawFraction().normalizedValue();
            
            // Применяем внешний знак (odd unaryMinusCount → отрицательный)
            // D3: signInfo — единственный источник внешнего знака
            if (ef.signInfo().unaryMinusCount() % 2 == 1) {
                value = value.negate();
            }
            
            CompoundFractionAnalysis analysis = CompoundFractionAnalysis.evaluated(value);
            results.add(new CompoundFractionAnalysisResult(analysis, node));
        }
        
        /**
         * Маппинг EvaluationErrorCode → CompoundEvaluationStatus (J3/K3/D5/F1).
         * D5: BUDGET_EXHAUSTED из EvaluationException/ExtractionResult
         * маппится в CompoundEvaluationStatus.BUDGET_EXHAUSTED.
         */
        private CompoundFractionAnalysis mapEvaluationErrorCode(EvaluationErrorCode errorCode) {
            return switch (errorCode) {
                case BUDGET_EXHAUSTED -> CompoundFractionAnalysis.budgetExhausted();
                case DIVISION_BY_ZERO,
                     UNSUPPORTED_OPERATION,
                     EVALUATION_ERROR,
                     EXPONENT_OUT_OF_RANGE,
                     ROOT_INDEX_OUT_OF_RANGE,
                     EVEN_ROOT_OF_NEGATIVE,
                     EXACT_ROOT_NOT_EXISTS,
                     RESULT_BITS_EXCEEDED,
                     TEMP_BITS_EXCEEDED,
                     ZERO_POWER_ZERO,
                     ZERO_NEGATIVE_POWER -> CompoundFractionAnalysis.notEvaluatable();
                default -> CompoundFractionAnalysis.notEvaluatable(); // консервативно
            };
        }
    }
}
