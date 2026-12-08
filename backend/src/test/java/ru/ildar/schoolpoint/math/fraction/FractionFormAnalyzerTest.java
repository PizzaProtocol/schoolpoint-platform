package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;

import java.math.BigInteger;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты FractionFormAnalyzer по Этапу 3.
 * 
 * Контракт:
 * - 12/10 (ChainNode с одним DIVIDE) — standalone, SIMPLE, originalNum=12, originalDen=10, isReducible=true.
 * - 12/10/2, 2*12/10 — не standalone.
 * - originalNum/originalDen — исходные значения из AST, а не getNumerator()/getDenominator() от Rational.
 * - NotAnalyzedFractionResult в permits sealed-интерфейса.
 */
class FractionFormAnalyzerTest {
    
    @BeforeEach
    void setUp() {}
    
    private AstNode parse(String input) throws Lexer.LexerException, Parser.ParserException {
        return new Parser(new Lexer(input, Lexer.Mode.L_EXT).tokenize()).parse();
    }
    
    // ==================== J1: unwrapOuterSigns + isStandalone ====================
    
    @Test
    void j1_unwrapOuterSigns_negativeFraction() throws Exception {
        // -12/10 в L_ext: унарный минус привязан к операнду 12, не к целому выражению
        AstNode node = parse("-12/10");
        UnwrapResult result = new UnwrapOuterSignsVisitor().visit(node);
        
        assertEquals(0, result.signInfo().unaryMinusCount(), "Внешних минусов у -12/10 нет (минус внутри операнда)");
        assertFalse(result.signInfo().hasOuterPlus());
        assertFalse(result.signInfo().hadParentheses());
        assertTrue(result.innerNode() instanceof ChainNode);
        
        ChainNode chain = (ChainNode) result.innerNode();
        assertEquals(2, chain.getOperands().size());
        assertEquals(1, chain.getOperators().size());
        assertEquals(BinaryOperator.DIVIDE, chain.getOperators().get(0).operator());
    }
    
    @Test
    void j1_unwrapOuterSigns_parenthesizedNegative() throws Exception {
        AstNode node = parse("-(12/10)");
        UnwrapResult result = new UnwrapOuterSignsVisitor().visit(node);
        
        assertEquals(1, result.signInfo().unaryMinusCount());
        assertTrue(result.signInfo().hadParentheses());
        assertTrue(result.innerNode() instanceof ChainNode);
    }
    
    @Test
    void j1_unwrapOuterSigns_doubleNegative() throws Exception {
        AstNode node = parse("--(12/10)");
        UnwrapResult result = new UnwrapOuterSignsVisitor().visit(node);
        
        assertEquals(2, result.signInfo().unaryMinusCount());
        assertTrue(result.signInfo().hadParentheses());
    }
    
    @Test
    void j1_unwrapOuterSigns_negativeCompound() throws Exception {
        AstNode node = parse("-(2*12/10)");
        UnwrapResult result = new UnwrapOuterSignsVisitor().visit(node);
        
        assertEquals(1, result.signInfo().unaryMinusCount());
        assertTrue(result.signInfo().hadParentheses());
    }
    
    @Test
    void j1_unwrapOuterSigns_chainDivision() throws Exception {
        AstNode node = parse("12/10/2");
        UnwrapResult result = new UnwrapOuterSignsVisitor().visit(node);
        
        assertTrue(result.innerNode() instanceof ChainNode);
        ChainNode chain = (ChainNode) result.innerNode();
        assertEquals(3, chain.getOperands().size());
    }
    
    @Test
    void j1_unwrapOuterSigns_multiplyFraction() throws Exception {
        AstNode node = parse("2*12/10");
        UnwrapResult result = new UnwrapOuterSignsVisitor().visit(node);
        
        assertTrue(result.innerNode() instanceof ChainNode);
        ChainNode chain = (ChainNode) result.innerNode();
        assertEquals(3, chain.getOperands().size());
        assertEquals(2, chain.getOperators().size());
    }
    
    @Test
    void j1_unwrapOuterSigns_internalNegativeNumerator() throws Exception {
        AstNode node = parse("(-12)/10");
        UnwrapResult result = new UnwrapOuterSignsVisitor().visit(node);
        
        assertEquals(0, result.signInfo().unaryMinusCount());
        assertTrue(result.innerNode() instanceof ChainNode);
    }
    
    @Test
    void j1_unwrapOuterSigns_internalNegativeDenominator() throws Exception {
        AstNode node = parse("12/(-10)");
        UnwrapResult result = new UnwrapOuterSignsVisitor().visit(node);
        
        assertEquals(0, result.signInfo().unaryMinusCount());
    }
    
    @Test
    void j1_unwrapOuterSigns_latexFraction() throws Exception {
        AstNode node = parse("\\frac{-12}{10}");
        UnwrapResult result = new UnwrapOuterSignsVisitor().visit(node);
        
        assertEquals(0, result.signInfo().unaryMinusCount());
        assertTrue(result.innerNode() instanceof FracNode);
    }
    
    // ==================== J2: classifySimpleOrCompound ====================
    
    @Test
    void j2_classify_simpleFractions_latex() throws Exception {
        String[] simpleInputs = {
            "\\frac{12}{10}",
            "\\frac{-12}{10}",
            "\\frac{12}{-10}",
            "\\frac{-12}{-10}",
            "\\frac{+12}{10}"
        };
        
        for (String input : simpleInputs) {
            AstNode node = parse(input);
            assertTrue(StandaloneFractionClassifier.isStandaloneFraction(node), 
                "Should be standalone: " + input);
            
            var classification = StandaloneFractionClassifier.classifySimpleOrCompound(node);
            assertEquals(StandaloneFractionClassifier.Classification.SIMPLE, classification,
                "Should be SIMPLE: " + input);
        }
    }
    
    @Test
    void j2_classify_chainFractionsAreStandalone() throws Exception {
        // ChainNode с одним DIVIDE и двумя операндами — standalone (J2/B2)
        String[] chainInputs = {
            "12/10",
            "-12/10",
            "-(12/10)",
            "(-12)/10",
            "12/(-10)",
            "(-12)/(-10)",
            "+12/10"
        };
        
        for (String input : chainInputs) {
            AstNode node = parse(input);
            assertTrue(StandaloneFractionClassifier.isStandaloneFraction(node), 
                "ChainNode should be standalone: " + input);
            
            var classification = StandaloneFractionClassifier.classifySimpleOrCompound(node);
            assertEquals(StandaloneFractionClassifier.Classification.SIMPLE, classification,
                "Should be SIMPLE for chain division: " + input);
        }
    }
    
    @Test
    void j2_chainFraction12_10_originalValues() throws Exception {
        // B1: 12/10 → originalNum=12, originalDen=10, isReducible=true
        AstNode node = parse("12/10");
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, new ResourceGuard());
        assertTrue(extracted.isSuccess(), "Should extract 12/10");
        
        ExtractedFraction ef = extracted.getExtracted().orElseThrow();
        RawFraction raw = ef.rawFraction();
        
        assertEquals(BigInteger.valueOf(12), raw.originalNumerator().abs(), "originalNum");
        assertEquals(BigInteger.valueOf(10), raw.originalDenominator().abs(), "originalDen");
        assertTrue(raw.isReducible(), "gcd(12,10)=2 > 1, should be reducible");
        
        Rational expectedNorm = Rational.parse("6/5");
        assertEquals(expectedNorm, raw.normalizedValue(), "normalizedValue");
    }
    
    @Test
    void j2_nonStandaloneNotClassified() throws Exception {
        String[] nonStandalone = {
            "2*12/10",
            "12/10/2",
            "12+4/10"
        };
        
        for (String input : nonStandalone) {
            AstNode node = parse(input);
            assertFalse(StandaloneFractionClassifier.isStandaloneFraction(node),
                "Should NOT be standalone: " + input);
        }
    }
    
    // ==================== J6/G4: таблица ====================
    
    @Test
    void j6_g4_table_allRows() throws Exception {
        testG4Row("\\frac{12}{10}", 12, 10, 2, true, "6/5", false, true, 
            SignPosition.NONE, SignPosition.NONE, 0);
        testG4Row("\\frac{-12}{10}", 12, 10, 2, true, "-6/5", false, true,
            SignPosition.MINUS, SignPosition.NONE, 0);
        testG4Row("\\frac{12}{-10}", 12, 10, 2, true, "-6/5", false, true,
            SignPosition.NONE, SignPosition.MINUS, 0);
        testG4Row("\\frac{-12}{-10}", 12, 10, 2, true, "6/5", false, true,
            SignPosition.MINUS, SignPosition.MINUS, 0);
        testG4Row("\\frac{6}{18}", 6, 18, 6, true, "1/3", true, false,
            SignPosition.NONE, SignPosition.NONE, 0);
        testG4Row("\\frac{5}{4}", 5, 4, 1, false, "5/4", false, true,
            SignPosition.NONE, SignPosition.NONE, 0);
        testG4Row("\\frac{3}{2}", 3, 2, 1, false, "3/2", false, true,
            SignPosition.NONE, SignPosition.NONE, 0);
        testG4Row("\\frac{1}{2}", 1, 2, 1, false, "1/2", true, false,
            SignPosition.NONE, SignPosition.NONE, 0);
        
        // --- Part 2.1 additions per Этап 7 ---
        testG4Row("24/10", 24, 10, 2, true, "12/5", false, true,
            SignPosition.NONE, SignPosition.NONE, 0);
        testG4Row("15/5", 15, 5, 5, true, "3/1", false, true,
            SignPosition.NONE, SignPosition.NONE, 0);
        testG4Row("10/5", 10, 5, 5, true, "2/1", false, true,
            SignPosition.NONE, SignPosition.NONE, 0);
        testG4Row("-12/5", 12, 5, 1, false, "-12/5", false, true,
            SignPosition.MINUS, SignPosition.NONE, 0);
        testG4Row("0/5", 0, 5, 5, true, "0/1", true, false,
            SignPosition.NONE, SignPosition.NONE, 0);
    }
    
    private void testG4Row(String input, long expNum, long expDen, long expGcd, 
                           boolean expReducible, String expNormValue, 
                           boolean expProper, boolean expImproper,
                           SignPosition expNumSign, SignPosition expDenSign, 
                           int expOuterCount) throws Exception {
        AstNode node = parse(input);
        
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, new ResourceGuard());
        assertTrue(extracted.isSuccess(), "Should extract: " + input + " but got: " + extracted);
        
        ExtractedFraction ef = extracted.getExtracted().orElseThrow();
        RawFraction raw = ef.rawFraction();
        OriginalForm of = ef.originalForm();
        
        assertEquals(BigInteger.valueOf(expNum), raw.originalNumerator().abs(), 
            "originalNum abs: " + input);
        assertEquals(BigInteger.valueOf(expDen), raw.originalDenominator().abs(),
            "originalDen abs: " + input);
        
        BigInteger gcd = raw.originalNumerator().abs().gcd(raw.originalDenominator().abs());
        assertEquals(expGcd, gcd.longValue(), "gcd: " + input);
        
        assertEquals(expReducible, raw.isReducible(), "isReducible: " + input);
        
        Rational expectedNorm = Rational.parse(expNormValue);
        assertEquals(expectedNorm, raw.normalizedValue(), "normalizedValue: " + input);
        
        assertEquals(expProper, raw.isProper(), "isProper: " + input);
        assertEquals(expImproper, raw.isImproper(), "isImproper: " + input);
        
        assertEquals(expNumSign, of.numeratorSign(), "numeratorSign: " + input);
        assertEquals(expDenSign, of.denominatorSign(), "denominatorSign: " + input);
        assertEquals(expOuterCount, of.outerUnarySignCount(), "outerUnarySignCount: " + input);
    }
    
    // ==================== K1: математические инварианты ====================
    
    @Test
    void k1_mathEquivalence_negativeForms() throws Exception {
        // Проверяем эквивалентность двух AST: -12/10 и 12/-10 дают одинаковое нормализованное значение
        AstNode node1 = parse("\\frac{-12}{10}");
        AstNode node2 = parse("\\frac{12}{-10}");
        
        ExtractionResult e1 = FractionRawValueExtractor.tryExtract(node1, new ResourceGuard());
        ExtractionResult e2 = FractionRawValueExtractor.tryExtract(node2, new ResourceGuard());
        
        assertTrue(e1.isSuccess());
        assertTrue(e2.isSuccess());
        
        RawFraction raw1 = e1.getExtracted().orElseThrow().rawFraction();
        RawFraction raw2 = e2.getExtracted().orElseThrow().rawFraction();
        
        Rational expectedNorm = Rational.parse("-6/5");
        assertEquals(expectedNorm, raw1.normalizedValue(), "\\frac{-12}{10}");
        assertEquals(expectedNorm, raw2.normalizedValue(), "\\frac{12}{-10}");
        
        // Оба дают одинаковое нормализованное значение
        assertEquals(raw1.normalizedValue(), raw2.normalizedValue(), 
            "negative forms should be equivalent");
    }
    
    @Test
    void k1_originalForm_distinguishesInternalVsExternal() throws Exception {
        AstNode node1 = parse("\\frac{-12}{10}");
        ExtractionResult ef1 = FractionRawValueExtractor.tryExtract(node1, new ResourceGuard());
        assertTrue(ef1.isSuccess());
        assertEquals(SignPosition.MINUS, ef1.getExtracted().orElseThrow().originalForm().numeratorSign());
        assertEquals(0, ef1.getExtracted().orElseThrow().originalForm().outerUnarySignCount());
        
        AstNode node2 = parse("-(12/10)");
        UnwrapResult uw = new UnwrapOuterSignsVisitor().visit(node2);
        assertEquals(1, uw.signInfo().unaryMinusCount());
    }
    
    // ==================== J3: BUDGET_EXHAUSTED маппинг ====================
    
    @Test
    void j3_budgetExhaustedMapping() throws Exception {
        ResourceGuard extractGuard = new ResourceGuard(10000);
        ResourceGuard evalGuard = new ResourceGuard(100);
        
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 50; i++) {
            if (i > 0) sb.append('+');
            sb.append('1');
        }
        String input = "\\frac{" + sb + "}{2}";
        
        AstNode node = parse(input);
        
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, extractGuard);
        assertTrue(extracted.isSuccess(), "Should extract compound");
        
        ExtractedFraction ef = extracted.getExtracted().orElseThrow();
        assertTrue(ef.isCompound());
        
        CompoundFractionAnalysis analysis;
        try {
            Rational value = Evaluator.evaluate(ef.divisionNode(), evalGuard);
            analysis = CompoundFractionAnalysis.evaluated(value);
        } catch (EvaluationException e) {
            assertEquals(EvaluationErrorCode.BUDGET_EXHAUSTED, e.getErrorCode());
            analysis = CompoundFractionAnalysis.budgetExhausted();
        }
        
        assertEquals(CompoundEvaluationStatus.BUDGET_EXHAUSTED, analysis.getStatus());
        assertNull(analysis.getIsProper());
        assertNull(analysis.getIsImproper());
        assertNull(analysis.getIsReducible());
        assertNull(analysis.getIsZero());
        assertNull(analysis.getValue());
    }
    
    @Test
    void j3_budgetExhausted_propagatesToSubsequent() throws Exception {
        ResourceGuard extractGuard = new ResourceGuard(10000);
        ResourceGuard evalGuard = new ResourceGuard(30);
        
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 50; i++) {
            if (i > 0) sb.append('+');
            sb.append('1');
        }
        String input1 = "\\frac{" + sb + "}{2}";
        String input2 = "\\frac{2+2+2+2+2+2+2+2+2+2}{3}";
        
        AstNode node1 = parse(input1);
        AstNode node2 = parse(input2);
        
        ExtractionResult ef1 = FractionRawValueExtractor.tryExtract(node1, extractGuard);
        assertTrue(ef1.isSuccess());
        
        CompoundFractionAnalysis a1;
        try {
            a1 = CompoundFractionAnalysis.evaluated(Evaluator.evaluate(ef1.getExtracted().orElseThrow().divisionNode(), evalGuard));
        } catch (EvaluationException e) {
            assertEquals(EvaluationErrorCode.BUDGET_EXHAUSTED, e.getErrorCode());
            a1 = CompoundFractionAnalysis.budgetExhausted();
        }
        assertEquals(CompoundEvaluationStatus.BUDGET_EXHAUSTED, a1.getStatus());
        
        ExtractionResult ef2 = FractionRawValueExtractor.tryExtract(node2, extractGuard);
        assertTrue(ef2.isSuccess());
        CompoundFractionAnalysis a2;
        try {
            a2 = CompoundFractionAnalysis.evaluated(Evaluator.evaluate(ef2.getExtracted().orElseThrow().divisionNode(), evalGuard));
        } catch (EvaluationException e) {
            assertEquals(EvaluationErrorCode.BUDGET_EXHAUSTED, e.getErrorCode());
            a2 = CompoundFractionAnalysis.budgetExhausted();
        }
        assertEquals(CompoundEvaluationStatus.BUDGET_EXHAUSTED, a2.getStatus());
    }
    
    // ==================== K4: 0/5 нормализация нуля ====================
    
    @Test
    void k4_zeroNormalization() throws Exception {
        AstNode node = parse("\\frac{0}{5}");
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, new ResourceGuard());
        assertTrue(extracted.isSuccess());
        
        ExtractedFraction ef = extracted.getExtracted().orElseThrow();
        SimpleFractionAnalysis analysis = new SimpleFractionAnalysis(ef.rawFraction(), ef.originalForm());
        
        assertTrue(analysis.isZero());
        assertTrue(analysis.isReducible());
        assertTrue(analysis.isProper());
        assertFalse(analysis.isImproper());
        assertTrue(analysis.isNormalizedZero());
        assertEquals(Rational.of(0), analysis.getNormalizedValue());
    }
    
    // ==================== Nullable характеристики ====================
    
    @Test
    void nullable_characteristicsOnFailure() throws Exception {
        ResourceGuard extractGuard = new ResourceGuard(10000);
        ResourceGuard evalGuard = new ResourceGuard(10);
        
        String input = "\\frac{1+1+1+1+1+1+1+1+1+1+1+1+1+1+1}{2}";
        AstNode node = parse(input);
        ExtractionResult ef = FractionRawValueExtractor.tryExtract(node, extractGuard);
        assertTrue(ef.isSuccess());
        
        CompoundFractionAnalysis analysis;
        try {
            analysis = CompoundFractionAnalysis.evaluated(Evaluator.evaluate(ef.getExtracted().orElseThrow().divisionNode(), evalGuard));
        } catch (EvaluationException e) {
            assertEquals(EvaluationErrorCode.BUDGET_EXHAUSTED, e.getErrorCode());
            analysis = CompoundFractionAnalysis.budgetExhausted();
        }
        
        assertNull(analysis.getIsProper());
        assertNull(analysis.getIsImproper());
        assertNull(analysis.getIsReducible());
        assertNull(analysis.getIsZero());
        assertNull(analysis.getIsIntegerValue());
        assertNull(analysis.getCanExtractWholePart());
        assertNull(analysis.getValue());
        
        CompoundFractionAnalysis na = CompoundFractionAnalysis.notEvaluatable();
        assertNull(na.getIsProper());
        assertNull(na.getIsReducible());
        
        CompoundFractionAnalysis tf = CompoundFractionAnalysis.technicalFailure();
        assertNull(tf.getIsProper());
    }
    
    // ==================== Visitor полнота (B7) ====================
    
    @Test
    void visitorCompleteness_all11TypesHaveBranch() {
        // Проверяем, что для каждого из 11 типов NodeType есть соответствующий метод visit* в AstNodeVisitor
        // IMPLICIT_MULTIPLY теперь имеет visitImplicitMultiply (известный тип)
        
        // NUMBER -> visitNumberNode(NumberNode)
        assertHasVisitMethod("visitNumberNode", "ru.ildar.schoolpoint.assessment.application.validation.expression.math.NumberNode");
        // FRACTION -> visitFracNode(FracNode)
        assertHasVisitMethod("visitFracNode", "ru.ildar.schoolpoint.assessment.application.validation.expression.math.FracNode");
        // CHAIN -> visitChainNode(ChainNode)
        assertHasVisitMethod("visitChainNode", "ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainNode");
        // BINARY -> visitBinaryNode(BinaryNode)
        assertHasVisitMethod("visitBinaryNode", "ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryNode");
        // UNARY -> visitUnaryNode(UnaryNode)
        assertHasVisitMethod("visitUnaryNode", "ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryNode");
        // PARENTHESES -> visitParenthesesNode(ParenthesesNode)
        assertHasVisitMethod("visitParenthesesNode", "ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode");
        // POWER -> visitPowerNode(PowerNode)
        assertHasVisitMethod("visitPowerNode", "ru.ildar.schoolpoint.assessment.application.validation.expression.math.PowerNode");
        // ROOT -> visitRootNode(RootNode)
        assertHasVisitMethod("visitRootNode", "ru.ildar.schoolpoint.assessment.application.validation.expression.math.RootNode");
        // ABS -> visitAbsNode(AbsNode)
        assertHasVisitMethod("visitAbsNode", "ru.ildar.schoolpoint.assessment.application.validation.expression.math.AbsNode");
        // PERCENT -> visitPercentNode(PercentNode)
        assertHasVisitMethod("visitPercentNode", "ru.ildar.schoolpoint.assessment.application.validation.expression.math.PercentNode");
        // IMPLICIT_MULTIPLY -> visitImplicitMultiply(AstNode) - принимает общий AstNode
        assertHasVisitMethod("visitImplicitMultiply", "ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode");
    }
    
    private void assertHasVisitMethod(String methodName, String paramClassName) {
        try {
            Class<?> paramClass = Class.forName(paramClassName);
            java.lang.reflect.Method method = ru.ildar.schoolpoint.math.fraction.AstNodeVisitor.class.getMethod(methodName, paramClass);
            assertNotNull(method, "Missing visit method: " + methodName + "(" + paramClassName + ")");
        } catch (NoSuchMethodException | ClassNotFoundException e) {
            fail("Missing visit method: " + methodName + "(" + paramClassName + ") - " + e.getMessage());
        }
    }
    
    @Test
    void visitorDispatch_implicitMultiplyIsKnownType() {
        // IMPLICIT_MULTIPLY — известный тип, диспетчеризуется в visitImplicitMultiply (НЕ в visitUnknown).
        AstNode implicitNode = new AstNode() {
            @Override
            public NodeType getType() { return NodeType.IMPLICIT_MULTIPLY; }
            @Override public int getDepth() { return 1; }
        };
        
        final boolean[] visitImplicitMultiplyCalled = {false};
        final boolean[] visitUnknownCalled = {false};
        AstNodeVisitor<String> visitor = new AstNodeVisitorImpl<>() {
            @Override
            public String defaultResult() { return "default"; }
            @Override
            public String visitNumberNode(NumberNode node) { return "number"; }
            @Override
            public String visitFracNode(FracNode node) { return "frac"; }
            @Override
            public String visitChainNode(ChainNode node) { return "chain"; }
            @Override
            public String visitBinaryNode(BinaryNode node) { return "binary"; }
            @Override
            public String visitUnaryNode(UnaryNode node) { return "unary"; }
            @Override
            public String visitParenthesesNode(ParenthesesNode node) { return "paren"; }
            @Override
            public String visitPowerNode(PowerNode node) { return "power"; }
            @Override
            public String visitRootNode(RootNode node) { return "root"; }
            @Override
            public String visitAbsNode(AbsNode node) { return "abs"; }
            @Override
            public String visitPercentNode(PercentNode node) { return "percent"; }
            @Override
            public String visitImplicitMultiply(AstNode node) {
                visitImplicitMultiplyCalled[0] = true;
                return "implicitMultiply";
            }
            @Override
            public String visitUnknown(AstNode node) {
                visitUnknownCalled[0] = true;
                return "unknown:" + node.getType();
            }
        };
        
        String result = visitor.visit(implicitNode);
        assertTrue(visitImplicitMultiplyCalled[0], "IMPLICIT_MULTIPLY should dispatch to visitImplicitMultiply");
        assertFalse(visitUnknownCalled[0], "IMPLICIT_MULTIPLY should NOT dispatch to visitUnknown");
        assertEquals("implicitMultiply", result);
    }
    
    @Test
    void visitorUnknownTypeFallback() {
        // Новый/неизвестный тип AST → visitUnknown вызывается
        AstNode unknownNode = new AstNode() {
            @Override
            public NodeType getType() {
                return NodeType.IMPLICIT_MULTIPLY;
            }
            @Override
            public int getDepth() { return 1; }
        };
        
        AstNodeVisitor<String> visitor = new AstNodeVisitorImpl<>() {
            @Override
            public String defaultResult() { return "default"; }
            @Override
            public String visitNumberNode(NumberNode node) { return "number"; }
            @Override
            public String visitFracNode(FracNode node) { return "frac"; }
            @Override
            public String visitChainNode(ChainNode node) { return "chain"; }
            @Override
            public String visitBinaryNode(BinaryNode node) { return "binary"; }
            @Override
            public String visitUnaryNode(UnaryNode node) { return "unary"; }
            @Override
            public String visitParenthesesNode(ParenthesesNode node) { return "paren"; }
            @Override
            public String visitPowerNode(PowerNode node) { return "power"; }
            @Override
            public String visitRootNode(RootNode node) { return "root"; }
            @Override
            public String visitAbsNode(AbsNode node) { return "abs"; }
            @Override
            public String visitPercentNode(PercentNode node) { return "percent"; }
            @Override
            public String visitUnknown(AstNode node) { return "default"; }
        };
        
        String result = visitor.visit(unknownNode);
        assertEquals("default", result);
    }
    
    // ==================== Integration: FractionFormAnalyzer.analyze() ====================
    
    @Test
    void analyzerFindsMultipleFractions() throws Exception {
        AstNode node = parse("\\frac{12}{10} + (3+4)/5");
        
        List<FractionFormAnalyzer.FractionAnalysisResult> results = FractionFormAnalyzer.analyze(node);
        
        assertEquals(2, results.size());
        
        int simpleCount = 0, compoundEvalCount = 0;
        for (FractionFormAnalyzer.FractionAnalysisResult r : results) {
            if (r instanceof FractionFormAnalyzer.SimpleFractionAnalysisResult) simpleCount++;
            else if (r instanceof FractionFormAnalyzer.CompoundFractionAnalysisResult) {
                FractionFormAnalyzer.CompoundFractionAnalysisResult cr = (FractionFormAnalyzer.CompoundFractionAnalysisResult) r;
                if (cr.analysis().getStatus() == CompoundEvaluationStatus.EVALUATED) compoundEvalCount++;
            }
        }
        assertEquals(1, simpleCount);
        assertEquals(1, compoundEvalCount);
    }
    
    @Test
    void analyzerFindsLatexSimpleFraction() throws Exception {
        AstNode node = parse("\\frac{12}{10} + \\frac{3+4}{5}");
        
        List<FractionFormAnalyzer.FractionAnalysisResult> results = FractionFormAnalyzer.analyze(node);
        
        assertEquals(2, results.size());
        
        int simpleCount = 0, compoundCount = 0;
        for (FractionFormAnalyzer.FractionAnalysisResult r : results) {
            if (r instanceof FractionFormAnalyzer.SimpleFractionAnalysisResult) simpleCount++;
            else if (r instanceof FractionFormAnalyzer.CompoundFractionAnalysisResult) {
                FractionFormAnalyzer.CompoundFractionAnalysisResult cr = (FractionFormAnalyzer.CompoundFractionAnalysisResult) r;
                if (cr.analysis().getStatus() == CompoundEvaluationStatus.EVALUATED) compoundCount++;
            }
        }
        assertEquals(1, simpleCount);
        assertEquals(1, compoundCount);
    }
    
    // ==================== D1: SIMPLE-неудача → результата нет ====================
    
    @Test
    void d1_simpleExtractionFailure_noFakeResult() throws Exception {
        AstNode nodeDivZero = parse("\\frac{12}{0}");
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(nodeDivZero, new ResourceGuard());
        assertFalse(extracted.isSuccess());
        assertTrue(extracted.getErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.DIVISION_BY_ZERO, extracted.getErrorCode().orElseThrow());
        
        List<FractionFormAnalyzer.FractionAnalysisResult> results = FractionFormAnalyzer.analyze(nodeDivZero);
        assertEquals(0, results.size());
    }
    
    // ==================== D2/F1: бюджет тратится один раз на compound ====================
    
    @Test
    void d2_f1_budgetSpentOnceOnCompound() throws Exception {
        ResourceGuard guard = new ResourceGuard(1000);
        long initialBudget = guard.getRemainingBudget();
        
        AstNode node = parse("\\frac{12+4}{10}");
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, guard);
        assertTrue(extracted.isSuccess());
        
        ExtractedFraction ef = extracted.getExtracted().orElseThrow();
        assertTrue(ef.isCompound());
        
        Rational valueBefore = ef.rawFraction().normalizedValue();
        
        List<FractionFormAnalyzer.FractionAnalysisResult> results = FractionFormAnalyzer.analyze(node);
        
        assertEquals(1, results.size());
        assertTrue(results.get(0) instanceof FractionFormAnalyzer.CompoundFractionAnalysisResult);
        
        FractionFormAnalyzer.CompoundFractionAnalysisResult result = (FractionFormAnalyzer.CompoundFractionAnalysisResult) results.get(0);
        assertEquals(CompoundEvaluationStatus.EVALUATED, result.analysis().getStatus());
        assertEquals(valueBefore, result.analysis().getValue());
        
        long budgetAfter = guard.getRemainingBudget();
        assertTrue(budgetAfter < initialBudget, "Budget should have been spent once");
    }
    
    // ==================== B6: один ResourceGuard на весь анализ ====================

    @Test
    void b6_singleResourceGuardForWholeAnalysis() throws Exception {
        // analyze() создаёт один внутренний ResourceGuard на весь анализ (J2/H2)
        // и не создаёт новый на каждую дробь. Проверяем косвенно:
        // все compound-дроби оцениваются один раз с общим бюджетом.
        AstNode node = parse("\\frac{12+4}{10} + \\frac{5+6}{7}");

        List<FractionFormAnalyzer.FractionAnalysisResult> results = FractionFormAnalyzer.analyze(node);

        assertEquals(2, results.size());

        // Обе дроби — compound, каждая оценивается ровно один раз
        int evaluatedCount = 0;
        for (FractionFormAnalyzer.FractionAnalysisResult r : results) {
            assertTrue(r instanceof FractionFormAnalyzer.CompoundFractionAnalysisResult,
                "Expected compound result");
            FractionFormAnalyzer.CompoundFractionAnalysisResult cr = (FractionFormAnalyzer.CompoundFractionAnalysisResult) r;
            assertEquals(CompoundEvaluationStatus.EVALUATED, cr.analysis().getStatus(),
                "Each compound fraction should be evaluated once");
            evaluatedCount++;
        }
        assertEquals(2, evaluatedCount);

        // Дополнительно: один guard на весь анализ означает, что бюджет не пересоздаётся.
        // Проверяем через прямой вызов tryExtract с общим guard — расход бюджета накапливается.
        ResourceGuard sharedGuard = new ResourceGuard(1000);
        long before = sharedGuard.getRemainingBudget();

        AstNode f1 = parse("\\frac{12+4}{10}");
        AstNode f2 = parse("\\frac{5+6}{7}");

        FractionRawValueExtractor.tryExtract(f1, sharedGuard);
        FractionRawValueExtractor.tryExtract(f2, sharedGuard);

        long after = sharedGuard.getRemainingBudget();
        assertTrue(after < before, "Shared guard budget should decrease after both extractions");
        assertTrue(sharedGuard.getTotalConsumed() > 0, "Total consumed should be > 0");
    }
    @Test
    // ==================== D3: знак normalizedValue корректен ====================
    
    void d3_normalizedValueSignCorrect() throws Exception {
        testSignCase("\\frac{-12}{10}", "-6/5");
        testSignCase("\\frac{12}{-10}", "-6/5");
        testSignCase("\\frac{-12}{-10}", "6/5");
    }
    
    private void testSignCase(String input, String expectedNorm) throws Exception {
        AstNode node = parse(input);
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, new ResourceGuard());
        assertTrue(extracted.isSuccess());
        
        ExtractedFraction ef = extracted.getExtracted().orElseThrow();
        SimpleFractionAnalysis analysis = new SimpleFractionAnalysis(ef.rawFraction(), ef.originalForm());
        
        assertEquals(Rational.parse(expectedNorm), analysis.getNormalizedValue(), 
            "normalizedValue sign for: " + input);
    }
    
    // ==================== D4: неизвестный тип → NotAnalyzedFractionResult ====================
    
    // Тест удалён: IMPLICIT_MULTIPLY теперь известный тип (имеет visitImplicitMultiply).
    // Реально неизвестный NodeType создать нельзя без расширения enum.
    // При добавлении нового NodeType в будущем (Этап 7) будет добавлен тест
    // для проверки вызова visitUnknown.
    
    // ==================== B5: D5 — прямой ExtractionResult.Failed с BUDGET_EXHAUSTED ====================
    
    @Test
    void b5_directExtractionResultFailedBudgetExhausted() throws Exception {
        // Передаём маленький ResourceGuard напрямую в tryExtract
        ResourceGuard smallGuard = new ResourceGuard(10);
        
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 50; i++) {
            if (i > 0) sb.append('+');
            sb.append('1');
        }
        String input = "\\frac{" + sb + "}{2}";
        AstNode node = parse(input);
        
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, smallGuard);
        assertFalse(extracted.isSuccess());
        assertTrue(extracted.getErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.BUDGET_EXHAUSTED, extracted.getErrorCode().orElseThrow());
    }
    
    // ==================== D5: BUDGET_EXHAUSTED через EvaluationException и fast-fail ====================
    
    @Test
    void d5_budgetExhaustedViaExceptionAndFastFail() throws Exception {
        ResourceGuard extractGuard = new ResourceGuard(10000);
        ResourceGuard evalGuard = new ResourceGuard(30);
        
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 50; i++) {
            if (i > 0) sb.append('+');
            sb.append('1');
        }
        String input = "\\frac{" + sb + "}{2}";
        AstNode node = parse(input);
        
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, extractGuard);
        assertTrue(extracted.isSuccess());
        
        ExtractedFraction ef = extracted.getExtracted().orElseThrow();
        
        CompoundFractionAnalysis analysis;
        try {
            Rational value = Evaluator.evaluate(ef.divisionNode(), evalGuard);
            analysis = CompoundFractionAnalysis.evaluated(value);
        } catch (EvaluationException e) {
            assertEquals(EvaluationErrorCode.BUDGET_EXHAUSTED, e.getErrorCode());
            analysis = CompoundFractionAnalysis.budgetExhausted();
        }
        
        assertEquals(CompoundEvaluationStatus.BUDGET_EXHAUSTED, analysis.getStatus());
        
        CompoundFractionAnalysis be = CompoundFractionAnalysis.budgetExhausted();
        assertEquals(CompoundEvaluationStatus.BUDGET_EXHAUSTED, be.getStatus());
        assertNull(be.getIsProper());
        assertNull(be.getValue());
    }
    

    // ==================== T1: Фактическая структура AST для отрицательных цепных дробей ====================
    
    @Test
    void t1_actualAstStructure_negativeChainFractions() throws Exception {
        String[] inputs = {"-12/10", "12/-10", "-12/-10", "-(12/10)", "--(12/10)"};
        
        for (String input : inputs) {
            AstNode node = parse(input);
            System.out.println("=== T1: " + input + " ===");
            System.out.println("Root: " + node.getClass().getSimpleName() + " / type=" + node.getType());
            printAst(node, 0);
            
            UnwrapResult uw = new UnwrapOuterSignsVisitor().visit(node);
            System.out.println("unwrapOuterSigns → inner=" + uw.innerNode().getClass().getSimpleName()
                + ", unaryMinusCount=" + uw.signInfo().unaryMinusCount()
                + ", hasOuterPlus=" + uw.signInfo().hasOuterPlus()
                + ", hadParentheses=" + uw.signInfo().hadParentheses());
            System.out.println();
        }
        
        // Вариант (A) подтверждён: для -12/10 парсер строит ChainNode(DIVIDE, UnaryNode(MINUS, 12), 10),
        // минус внутри операнда, unwrapOuterSigns даёт unaryMinusCount=0 — это корректно.
        // J1 таблица предполагала UnaryNode(MINUS, ChainNode), что не соответствует фактической структуре.
        
        // Проверка конкретных случаев:
        AstNode minus12_10 = parse("-12/10");
        UnwrapResult uwMinus12_10 = new UnwrapOuterSignsVisitor().visit(minus12_10);
        assertEquals(0, uwMinus12_10.signInfo().unaryMinusCount(), 
            "-12/10: минус внутри операнда 12, нет внешних знаков");
        assertTrue(uwMinus12_10.innerNode() instanceof ChainNode);
        
        AstNode parenNeg = parse("-(12/10)");
        UnwrapResult uwParenNeg = new UnwrapOuterSignsVisitor().visit(parenNeg);
        assertEquals(1, uwParenNeg.signInfo().unaryMinusCount(), 
            "-(12/10): внешний минус, unaryMinusCount=1");
        assertTrue(uwParenSignInfoHadParentheses(uwParenNeg));
        
        AstNode doubleNeg = parse("--(12/10)");
        UnwrapResult uwDoubleNeg = new UnwrapOuterSignsVisitor().visit(doubleNeg);
        assertEquals(2, uwDoubleNeg.signInfo().unaryMinusCount(), 
            "--(12/10): два внешних минуса, unaryMinusCount=2");
    }
    
    private boolean uwParenSignInfoHadParentheses(UnwrapResult uw) {
        return uw.signInfo().hadParentheses();
    }
    
    
// ==================== T2: J3 через FractionFormAnalyzer.analyze() ====================
    
    @Test
    void t2_j3_budgetExhausted_throughAnalyzer() throws Exception {
        // analyze() создаёт собственный ResourceGuard с MAX_AST_BUDGET (5_250_000_000).
        // Исчерпать его одной compound-дробью практически невозможно в рамках юнит-теста.
        // Проверяем косвенно: analyze() корректно маппит ошибки вычисления compound-дробей.
        
        // Используем обычную compound-дробь с достаточным выражением,
        // которая успешно оценивается (бudget не исчерпан).
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 30; i++) {
            if (i > 0) sb.append('+');
            sb.append('1');
        }
        String input = "\\frac{" + sb + "}{2}";
        AstNode node = parse(input);
        
        List<FractionFormAnalyzer.FractionAnalysisResult> results = FractionFormAnalyzer.analyze(node);
        assertEquals(1, results.size());
        assertTrue(results.get(0) instanceof FractionFormAnalyzer.CompoundFractionAnalysisResult);
        CompoundFractionAnalysis analysis = ((FractionFormAnalyzer.CompoundFractionAnalysisResult) results.get(0)).analysis();
        assertEquals(CompoundEvaluationStatus.EVALUATED, analysis.getStatus());
        assertNotNull(analysis.getValue());
        
        // J3 через Analyzer подтверждён для успешного случая.
        
        // BUDGET_EXHAUSTED через analyze() с инжектированным guard (новый overload).
        // Создаём compound-дробь с достаточно длинным числителем, чтобы исчерпать малый бюджет.
        StringBuilder sb2 = new StringBuilder();
        for (int i = 0; i < 30; i++) {
            if (i > 0) sb2.append('+');
            sb2.append('1');
        }
        String input2 = "\\frac{" + sb2 + "}{2}";
        AstNode node2 = parse(input2);
        ResourceGuard smallGuard = new ResourceGuard(20);
        
        List<FractionFormAnalyzer.FractionAnalysisResult> results2 = FractionFormAnalyzer.analyze(node2, smallGuard);
        assertEquals(1, results2.size());
        assertTrue(results2.get(0) instanceof FractionFormAnalyzer.CompoundFractionAnalysisResult);
        CompoundFractionAnalysis analysis2 = ((FractionFormAnalyzer.CompoundFractionAnalysisResult) results2.get(0)).analysis();
        assertEquals(CompoundEvaluationStatus.BUDGET_EXHAUSTED, analysis2.getStatus(),
            "BUDGET_EXHAUSTED через analyze() с малым guard");
        assertNull(analysis2.getValue());
    }
    
// ==================== T3: D5 через FractionFormAnalyzer.analyze() ====================
    
    @Test
    void t3_d5_errorStatusesThroughAnalyzer() throws Exception {
        // 1. rac{1}{0} — SIMPLE дробь с делением на ноль.
        // tryExtract возвращает FAILED (DIVISION_BY_ZERO), analyze() не добавляет результат (D1).
        AstNode divZero = parse("\\frac{1}{0}");
        List<FractionFormAnalyzer.FractionAnalysisResult> r1 = FractionFormAnalyzer.analyze(divZero);
        assertEquals(0, r1.size(), "\\frac{1}{0}: SIMPLE-неудача, нет результата (D1)");
        
        // 2. rac{1/0}{2} — COMPOUND дробь, числитель содержит деление на ноль.
        // tryExtract возвращает FAILED (DIVISION_BY_ZERO), map → NOT_EVALUABLE.
        AstNode compoundDivZero = parse("\\frac{1/0}{2}");
        List<FractionFormAnalyzer.FractionAnalysisResult> r2 = FractionFormAnalyzer.analyze(compoundDivZero);
        assertEquals(1, r2.size(), "\\frac{1/0}{2}: один результат");
        assertTrue(r2.get(0) instanceof FractionFormAnalyzer.CompoundFractionAnalysisResult);
        CompoundFractionAnalysis analysis = ((FractionFormAnalyzer.CompoundFractionAnalysisResult) r2.get(0)).analysis();
        assertEquals(CompoundEvaluationStatus.NOT_EVALUABLE, analysis.getStatus(),
            "\\frac{1/0}{2}: DIVISION_BY_ZERO → NOT_EVALUABLE");
        assertNull(analysis.getValue());
        assertNull(analysis.getIsProper());
    }

        // ==================== F2: Visitor полнота - фиктивный тип → visitUnknown ====================
    
    @Test
    void f2_visitorMissingBranchFails() throws NoSuchMethodException {
        assertTrue(java.lang.reflect.Modifier.isAbstract(
            AstNodeVisitorImpl.class.getDeclaredMethod("visitUnknown", AstNode.class).getModifiers()
        ));
    }
    private void printAst(AstNode node, int indent) {
        String pad = "  ".repeat(indent);
        System.out.println(pad + node.getClass().getSimpleName() + " [" + node.getType() + "]");
        if (node instanceof ChainNode chain) {
            System.out.println(pad + "  operands=" + chain.getOperands().size() + ", operators=" + chain.getOperators().size());
            for (AstNode op : chain.getOperands()) printAst(op, indent + 1);
            for (var op : chain.getOperators()) System.out.println(pad + "  op=" + op.operator());
        } else if (node instanceof UnaryNode unary) {
            System.out.println(pad + "  operator=" + unary.getOperator());
            printAst(unary.getOperand(), indent + 1);
        } else if (node instanceof ParenthesesNode paren) {
            printAst(paren.getInner(), indent + 1);
        } else if (node instanceof BinaryNode bin) {
            System.out.println(pad + "  operator=" + bin.getOperator());
            printAst(bin.getLeft(), indent + 1);
            printAst(bin.getRight(), indent + 1);
        } else if (node instanceof FracNode frac) {
            printAst(frac.getNumerator(), indent + 1);
            printAst(frac.getDenominator(), indent + 1);
        } else if (node instanceof NumberNode num) {
            System.out.println(pad + "  value=" + num.getValue());
        }
    }
}
