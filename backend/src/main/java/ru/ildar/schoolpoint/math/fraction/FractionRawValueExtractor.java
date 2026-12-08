package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryOperator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.FracNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.NumberNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Rational;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryOperator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Evaluator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationException;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;

import java.math.BigInteger;
import java.util.List;
import java.util.Optional;
import java.util.logging.Logger;

/**
 * Extractor для извлечения и анализа standalone-дробей (H4/H5/J5).
 * 
 * <p>D5: Возвращает ExtractionResult с причиной отказа, а не голый Optional.
 * <p>D2/F1: Оценка происходит ЗДЕСЬ один раз. FractionFormAnalyzer не вызывает Evaluator повторно.
 *     buildRawFraction возвращает RawFractionResult с причиной.
 * <p>D3: divisionNode() содержит только внутреннюю дробь БЕЗ внешних знаков.
 *     signInfo содержит все внешние унарные знаки ровно один раз.
 */
public final class FractionRawValueExtractor {
    
    private static final Logger LOG = Logger.getLogger(FractionRawValueExtractor.class.getName());
    
    private FractionRawValueExtractor() {}
    
    /**
     * Пытается извлечь дробь для анализа.
     * 
     * @param node узел AST
     * @param budget общий бюджет на оценку compound-операндов
     * @return ExtractionResult с извлечённой дробью или причиной отказа
     */
    public static ExtractionResult tryExtract(AstNode node, ResourceGuard budget) {
        if (node == null) return ExtractionResult.failedSimple(node);
        
        // 1. Раскрываем внешние знаки (J1)
        UnwrapResult uw = new UnwrapOuterSignsVisitor().visit(node);
        
        // 2. Проверяем структурную единицу
        if (!StandaloneFractionClassifier.isStandaloneFraction(uw.innerNode())) {
            return ExtractionResult.failedSimple(node); // НЕ standalone
        }
        
        AstNode inner = uw.innerNode();
        
        // 3. Классифицируем операнды (J2)
        var classification = StandaloneFractionClassifier.classifySimpleOrCompound(uw.innerNode());
        
        // 4. Строим RawFraction (J5) — требует оценки операндов
        RawFractionResult rawResult = buildRawFraction(inner, uw.signInfo(), budget);
        if (!rawResult.isSuccess()) {
            // Ошибка оценки — возвращаем с кодом ошибки
            return ExtractionResult.failed(rawResult.getErrorCode().orElseThrow(), node);
        }
        
        // 5. OriginalForm (J4)
        OriginalForm orig = buildOriginalForm(inner, uw.signInfo());
        
        ExtractedFraction extracted = new ExtractedFraction(inner, uw.signInfo(), rawResult.getRawFraction().orElseThrow(), orig, classification);
        return ExtractionResult.success(extracted);
    }
    
    /**
     * Строит RawFraction из внутреннего узла дроби.
     * Для SIMPLE — операнды должны быть NumberNode/UnaryNode над NumberNode.
     * Для COMPOUND — оценка через Evaluator с бюджетом.
     * 
     * F1: Возвращает RawFractionResult с причиной. Никакого повторного Evaluator.evaluate.
     * D2: Оценка происходит ЗДЕСЬ один раз. FractionFormAnalyzer не вызывает Evaluator повторно.
     * D3: Внутренняя дробь НЕ содержит внешний знак.
     *     Внешний знак полностью в signInfo.unaryMinusCount.
     */
    private static RawFractionResult buildRawFraction(AstNode inner, SignInfo signInfo, ResourceGuard budget) {
        try {
            Rational numValue, denValue;
            
            if (inner instanceof FracNode frac) {
                numValue = extractRationalValue(frac.getNumerator(), budget);
                denValue = extractRationalValue(frac.getDenominator(), budget);
            } else if (inner instanceof BinaryNode bin && bin.getOperator() == BinaryOperator.DIVIDE) {
                numValue = extractRationalValue(bin.getLeft(), budget);
                denValue = extractRationalValue(bin.getRight(), budget);
            } else if (inner instanceof ChainNode chain) {
                List<AstNode> operands = chain.getOperands();
                numValue = extractRationalValue(operands.get(0), budget);
                denValue = extractRationalValue(operands.get(1), budget);
            } else {
                return RawFractionResult.failure(EvaluationErrorCode.EVALUATION_ERROR);
            }
            
            if (denValue == null || numValue == null) {
                return RawFractionResult.failure(EvaluationErrorCode.EVALUATION_ERROR);
            }
            
            if (denValue.isZero()) {
                return RawFractionResult.failure(EvaluationErrorCode.DIVISION_BY_ZERO);
            }
            
            // D3: Внутренняя дробь НЕ содержит внешний знак.
            // Внешний знак полностью в signInfo.unaryMinusCount.
            // Здесь просто делим Rational'ы — знак результата корректен для внутренней дроби.
            Rational fractionValue = numValue.divide(denValue, budget);
            
            // K1: originalNumerator/originalDenominator — значения ДО применения внешнего знака.
            // Для целочисленных операндов (NumberNode) значение хранится в Rational.numerator,
            // denominator всегда = 1. Используем getNumerator() для обоих компонентов.
            // Знак переносится в OriginalForm (numeratorSign/denominatorSign), поэтому
            // originalNum/originalDen хранятся по модулю.
            BigInteger originalNum = numValue.getNumerator().abs();
            BigInteger originalDen = denValue.getNumerator().abs();
            
            // Каноническое значение (уже сокращено через divide)
            Rational normValue = fractionValue;
            
            // Нормализованные числитель/знаменатель (знак в числителе, знаменатель > 0)
            BigInteger normNum = normValue.getNumerator();
            BigInteger normDen = normValue.getDenominator();
            
            RawFraction raw = new RawFraction(originalNum, originalDen, normNum, normDen, normValue);
            return RawFractionResult.success(raw);
            
        } catch (EvaluationException e) {
            LOG.fine("Fraction operand evaluation failed: " + e.getErrorCode());
            return RawFractionResult.failure(e.getErrorCode());
        } catch (Exception e) {
            LOG.fine("Fraction operand evaluation failed: " + e.getMessage());
            return RawFractionResult.failure(EvaluationErrorCode.EVALUATION_ERROR);
        }
    }
    
    /**
     * Извлекает Rational значение из операнда.
     * Для SIMPLE: NumberNode или UnaryNode(PLUS/MINUS) над NumberNode.
     * Для COMPOUND: полная оценка через Evaluator с бюджетом.
     */
    private static Rational extractRationalValue(AstNode operand, ResourceGuard budget) throws EvaluationException {
        if (operand instanceof NumberNode num) {
            return num.getValue();
        }
        
        if (operand instanceof UnaryNode unary) {
            if (unary.getOperator() == UnaryOperator.PLUS) {
                return extractRationalValue(unary.getOperand(), budget);
            }
            if (unary.getOperator() == UnaryOperator.MINUS) {
                return extractRationalValue(unary.getOperand(), budget).negate();
            }
        }
        
        // ParenthesesNode — рекурсивно
        if (operand instanceof ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode paren) {
            return extractRationalValue(paren.getInner(), budget);
        }
        
        // Составной операнд — полная оценка через Evaluator с бюджетом
        return Evaluator.evaluate(operand, budget);
    }
    
    /**
     * Строит OriginalForm из внутреннего узла и signInfo (J4/K1).
     * D3: signInfo.unaryMinusCount — единственный источник внешнего знака.
     */
    private static OriginalForm buildOriginalForm(AstNode inner, SignInfo signInfo) {
        SignPosition numSign = SignPosition.NONE;
        SignPosition denSign = SignPosition.NONE;
        
        if (inner instanceof FracNode frac) {
            numSign = extractSignFromOperand(frac.getNumerator());
            denSign = extractSignFromOperand(frac.getDenominator());
        } else if (inner instanceof BinaryNode bin) {
            numSign = extractSignFromOperand(bin.getLeft());
            denSign = extractSignFromOperand(bin.getRight());
        } else if (inner instanceof ChainNode chain) {
            numSign = extractSignFromOperand(chain.getOperands().get(0));
            denSign = extractSignFromOperand(chain.getOperands().get(1));
        }
        
        // K1: outerUnarySignCount = signInfo.unaryMinusCount
        return new OriginalForm(numSign, denSign, signInfo.unaryMinusCount());
    }
    
    /**
     * Извлекает знак из операнда: NONE/PLUS/MINUS от внутреннего UnaryNode.
     * Только для SIMPLE операндов (NumberNode или UnaryNode над NumberNode).
     */
    private static SignPosition extractSignFromOperand(AstNode operand) {
        if (operand instanceof NumberNode) {
            return SignPosition.NONE;
        }
        if (operand instanceof UnaryNode unary) {
            if (unary.getOperator() == UnaryOperator.MINUS) {
                return SignPosition.MINUS;
            }
            if (unary.getOperator() == UnaryOperator.PLUS) {
                return SignPosition.PLUS;
            }
        }
        if (operand instanceof ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode paren) {
            return extractSignFromOperand(paren.getInner());
        }
        return SignPosition.NONE;
    }
}
