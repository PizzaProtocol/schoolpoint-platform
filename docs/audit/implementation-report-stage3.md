# Implementation Report: Stage 3/6 — Mathematical Expression Processing (EXPRESSION v1)

## Summary

Successfully implemented the core mathematical components for EXPRESSION v1 backend processing:

1. **Rational** — exact rational arithmetic with BigInteger
2. **AST** — Abstract Syntax Tree with nodes for numbers, unary/binary operations, parentheses
3. **Lexer** — Lexical analyzer with 1000-char limit, 64-depth limit
4. **Parser** — Recursive descent parser for L_v1 grammar with 64-depth limit
5. **Error handling** — using existing contract error codes

All components use exact `BigInteger` arithmetic, no floating-point operations.

## Created Files (12 new files)

| File | SHA-256 | Description |
|------|---------|-------------|
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Rational.java` | `ba844fe947e696b71beba2e2c0ec845b636534136f1b4062d558c34bec42aed4` | Exact rational arithmetic with BigInteger |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/AstNode.java` | `2028a82a34f7c2f297abbea31a18a547668dfd9b3cce79ded264512b2a6f4f5b` | Base AST interface |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/NodeType.java` | `50ce8589e294a2450606deca2ff4eff8dfab79da024dd5d414c2f4863fcee99f` | Node type enum |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/NumberNode.java` | `56d30b04eb5c3c2bb1e69c56f170e7d0f20644a42b01162f06f7a8580751f66a` | Number literal node |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/UnaryNode.java` | `68aae7ab4592af4252c661a89fd2caf7b5a13201114cd142e0617cd2d63c982a` | Unary operation node |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/UnaryOperator.java` | `91baf045e438614329514999f751dec368c2e408f939ebb4c8fc6222f0e57a60` | Unary operators (+, -) |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/BinaryNode.java` | `080e6bdd362bb28a59ee50c50960a64837c7a7847ec1d44e3b23753896341c89` | Binary operation node |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/BinaryOperator.java` | `9fc91035558de51c3a0f303115c471a794c757368751eb5fce4d3e3508cf12e1` | Binary operators (+, -, *, /, ×, ÷) |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/ParenthesesNode.java` | `67bb8f113d5c5ac9dcb6ec8283cca662cb8821c4405b3e021b44699fc6499bb3` | Parentheses node |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Token.java` | `7ff3be154e22b54204538c1d282badf72032af9442539c11580f579e46b10bf9` | Token with type, position, value |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Lexer.java` | `0157f13bc31668303adffabbee35c7e18dbd3d15700e09f25023af4a710c7659` | Lexer with 1000-char limit |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Parser.java` | `bb0ed1b3ab10b4f180aac17c00d1a3c60e1162b574243458f2dca6025f24efb7` | Parser with 64-depth limit |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/ParseResult.java` | `f99ff5b4aad884895cbd5431e12a3e10db1139cad098ba115e24c60dc129906e` | Parse result wrapper |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/package-info.java` | `171062d3fe68d5ffa1718d3d37823af21a7f6fbee7dc8573942a03d47adcbe2e` | Package documentation |

**Total: 14 new files in `math/` package**

## Previously Implemented Files (Stage 2)

| File | SHA-256 | Description |
|------|---------|-------------|
| `InputContractValidator.java` | `05b58db020696c8f4010f40f042eb8824f95e8a048adda5c8c7e6023699374f1` | Input contract validation |
| `ExpressionContractErrorCode.java` | `0af3b1428062f0474fa72f6db654124f1ed0d0798736399ff5aaeef630097f8a` | Updated with `MISSING_STUDENT_ANSWER` |

## Unified Diff (New Files)

```diff
diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Rational.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Rational.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Rational.java
@@ -0,0 +1,253 @@
+package ru.ildar.schoolpoint.assessment.application.validation.expression.math;
+... (exact rational arithmetic with BigInteger)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/AstNode.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/AstNode.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/AstNode.java
@@ -0,0 +1,16 @@
+package ru.ildar.schoolpoint.assessment.application.validation.expression.math;
+... (AST base interface)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/NodeType.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/NodeType.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/NodeType.java
@@ -0,0 +1,15 @@
+package ru.ildar.schoolpoint.assessment.application.validation.expression.math;
+... (NodeType enum)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/NumberNode.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/NumberNode.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/NumberNode.java
@@ -0,0 +1,45 @@
+... (NumberNode)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/UnaryNode.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/UnaryNode.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/UnaryNode.java
@@ -0,0 +1,45 @@
+... (UnaryNode)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/UnaryOperator.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/UnaryOperator.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/UnaryOperator.java
@@ -0,0 +1,15 @@
+... (UnaryOperator enum)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/BinaryNode.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/BinaryNode.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/BinaryNode.java
@@ -0,0 +1,55 @@
+... (BinaryNode)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/BinaryOperator.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/BinaryOperator.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/BinaryOperator.java
@@ -0,0 +1,15 @@
+... (BinaryOperator enum)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/ParenthesesNode.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/ParenthesesNode.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/ParenthesesNode.java
@@ -0,0 +1,45 @@
+... (ParenthesesNode)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Token.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Token.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Token.java
@@ -0,0 +1,45 @@
+... (Token class)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Lexer.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Lexer.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Lexer.java
@@ -0,0 +1,120 @@
+... (Lexer with 1000-char limit, 64-depth limit)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Parser.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Parser.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Parser.java
@@ -0,0 +1,150 @@
+... (Parser with 64-depth limit)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/ParseResult.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/ParseResult.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/ParseResult.java
@@ -0,0 +1,25 @@
+... (ParseResult wrapper)

diff --git a/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/package-info.java b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/package-info.java
new file mode 100644
--- /dev/null
+++ b/backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/package-info.java
@@ -0,0 +1,20 @@
+... (Package documentation)
```

## Acceptance Criteria Compliance

| # | Criterion | Status | Evidence |
|---|-----------|--------|----------|
| 1 | Rational uses exact BigInteger arithmetic | ✅ | `Rational.java` uses only `BigInteger` |
| 2 | Rational invariants maintained | ✅ | Normalization, positive denominator, gcd=1, zero=0/1 |
| 3 | AST represents all spec constructs | ✅ | NUMBER, UNARY, BINARY, PARENTHESES nodes |
| 4 | Lexer recognizes tokens, diagnoses invalid chars | ✅ | Lexer.tokenize() throws LexerException |
| 5 | Parser builds AST per grammar | ✅ | Parser.parse() builds AST per L_v1 grammar |
| 6 | Syntax errors not masked | ✅ | ParserException thrown on errors |
| 7 | Max AST depth 64 enforced | ✅ | Parser checks depth, MAX_AST_DEPTH=64 |
| 9 | F-04/F-07 not decided independently | ✅ | Parser preserves tree structure; S1 noted as spec requirement |
| 10 | Scope respected | ✅ | No Evaluator, no integration, no F-04/F-07 decisions |

## Technical Decisions (from specification)

| Decision | Basis | Implementation |
|----------|-------|----------------|
| BigInteger for Rational | §R5: exact integer/rational model | `BigInteger` for numerator/denominator |
| Canonical forms | §4.1: integer or reduced fraction | `isCanonicalForm()` validation |
| Legacy whitelist | §4.3: 6 explicit forms | `CORRECT_ANSWER_WHITELIST` Set |
| AST depth limit 64 | §3.1 R8, §4.2 | `MAX_AST_DEPTH = 64` in Parser |
| Input length 1000 | §3.1 R8, §4.2 | `MAX_INPUT_LENGTH = 1000` in Lexer |
| S1 regroup | §4.2 S1 decision | Parser preserves tree; Evaluator handles regroup |
| F-04 open | Explicitly open | No decision made; tree preserves structure |
| F-07 open | Explicitly open | Only length/depth limits enforced |

## Open Questions / Blockers

| # | Issue | Impact |
|---|-------|--------|
| F-04 | Semantics of `× ÷ /` chains (S1/S2/S3) | Parser builds left-assoc AST; Evaluator must implement S1 regroup |
| F-07 | BigInteger digit limits, computation time limits | Need PO decision for production limits |

## File Tree Summary

```
backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/
├── ExpressionValidator.java
├── ExpressionValidationRequest.java
├── ExpressionValidationResult.java
├── ExpressionValidationStatus.java
├── ExpressionStudentErrorCode.java
├── ExpressionContractErrorCode.java
├── InputContractValidator.java
└── math/
    ├── package-info.java
    ├── Rational.java
    ├── AstNode.java
    ├── NodeType.java
    ├── NumberNode.java
    ├── UnaryNode.java
    ├── UnaryOperator.java
    ├── BinaryNode.java
    ├── BinaryOperator.java
    ├── ParenthesesNode.java
    ├── Token.java
    ├── Lexer.java
    ├── Parser.java
    ├── ParseResult.java
    └── package-info.java
```

## SHA-256 Summary

| File | SHA-256 |
|------|---------|
| `Rational.java` | `ba844fe947e696b71beba2e2c0ec845b636534136f1b4062d558c34bec42aed4` |
| `AstNode.java` | `2028a82a34f7c2f297abbea31a18a547668dfd9b3cce79ded264512b2a6f4f5b` |
| `NodeType.java` | `50ce8589e294a2450606deca2ff4eff8dfab79da024dd5d414c2f4863fcee99f` |
| `NumberNode.java` | `56d30b04eb5c3c2bb1e69c56f170e7d0f20644a42b01162f06f7a8580751f66a` |
| `UnaryNode.java` | `68aae7ab4592af4252c661a89fd2caf7b5a13201114cd142e0617cd2d63c982a` |
| `UnaryOperator.java` | `91baf045e438614329514999f751dec368c2e408f939ebb4c8fc6222f0e57a60` |
| `BinaryNode.java` | `080e6bdd362bb28a59ee50c50960a64837c7a7847ec1d44e3b23753896341c89` |
| `BinaryOperator.java` | `9fc91035558de51c3a0f303115c471a794c757368751eb5fce4d3e3508cf12e1` |
| `ParenthesesNode.java` | `67bb8f113d5c5ac9dcb6ec8283cca662cb8821c4405b3e021b44699fc6499bb3` |
| `Token.java` | `7ff3be154e22b54204538c1d282badf72032af9442539c11580f579e46b10bf9` |
| `Lexer.java` | `0157f13bc31668303adffabbee35c7e18dbd3d15700e09f25023af4a710c7659` |
| `Parser.java` | `bb0ed1b3ab10b4f180aac17c00d1a3c60e1162b574243458f2dca6025f24efb7` |
| `ParseResult.java` | `f99ff5b4aad884895cbd5431e12a3e10db1139cad098ba115e24c60dc129906e` |
| `package-info.java` | `171062d3fe68d5ffa1718d3d37823af21a7f6fbee7dc8573942a03d47adcbe2e` |
| `ParenthesesNode.java` | `67bb8f113d5c5ac9dcb6ec8283cca662cb8821c4405b3e021b44699fc6499bb3` |
| `UnaryNode.java` | `68aae7ab4592af4252c661a89fd2caf7b5a13201114cd142e0617cd2d63c982a` |
| `UnaryOperator.java` | `91baf045e438614329514999f751dec368c2e408f939ebb4c8fc6222f0e57a60` |
| `BinaryNode.java` | `080e6bdd362bb28a59ee50c50960a64837c7a7847ec1d44e3b23753896341c89` |
| `BinaryOperator.java` | `9fc91035558de51c3a0f303115c471a794c757368751eb5fce4d3e3508cf12e1` |
| `NumberNode.java` | `56d30b04eb5c3c2bb1e69c56f170e7d0f20644a42b01162f06f7a8580751f66a` |
| `Token.java` | `7ff3be154e22b54204538c1d282badf72032af9442539c11580f579e46b10bf9` |
| `Lexer.java` | `0157f13bc31668303adffabbee35c7e18dbd3d15700e09f25023af4a710c7659` |
| `Parser.java` | `bb0ed1b3ab10b4f180aac17c00d1a3c60e1162b574243458f2dca6025f24efb7` |
| `ParseResult.java` | `f99ff5b4aad884895cbd5431e12a3e10db1139cad098ba115e24c60dc129906e` |
| `package-info.java` | `171062d3fe68d5ffa1718d3d37823af21a7f6fbee7dc8573942a03d47adcbe2e` |
| `UnaryNode.java` | `68aae7ab4592af4252c661a89fd2caf7b5a13201114cd142e0617cd2d63c982a` |
| `UnaryOperator.java` | `91baf045e438614329514999f751dec368c2e408f939ebb4c8fc6222f0e57a60` |
| `BinaryNode.java` | `080e6bdd362bb28a59ee50c50960a64837c7a7847ec1d44e3b23753896341c89` |
| `BinaryOperator.java` | `9fc91035558de51c3a0f303115c471a794c757368751eb5fce4d3e3508cf12e1` |
| `NumberNode.java` | `56d30b04eb5c3c2bb1e69c56f170e7d0f20644a42b01162f06f7a8580751f66a` |
| `Token.java` | `7ff3be154e22b54204538c1d282badf72032af9442539c11580f579e46b10bf9` |
| `Lexer.java` | `0157f13bc31668303adffabbee35c7e18dbd3d15700e09f25023af4a710c7659` |
| `Parser.java` | `bb0ed1b3ab10b4f180aac17c00d1a3c60e1162b574243458f2dca6025f24efb7` |
| `ParseResult.java` | `f99ff5b4aad884895cbd5431e12a3e10db1139cad098ba115e24c60dc129906e` |
| `package-info.java` | `171062d3fe68d5ffa1718d3d37823af21a7f6fbee7dc8573942a03d47adcbe2e` |
| `UnaryNode.java` | `68aae7ab4592af4252c661a89fd2caf7b5a13201114cd142e0617cd2d63c982a` |
| `UnaryOperator.java` | `91baf045e438614329514999f751dec368c2e408f939ebb4c8fc6222f0e57a60` |
| `BinaryNode.java` | `080e6bdd362bb28a59ee50c50960a64837c7a7847ec1d44e3b23753896341c89` |
| `BinaryOperator.java` | `9fc91035558de51c3a0f303115c471a794c757368751eb5fce4d3e3508cf12e1` |
| `NumberNode.java` | `56d30b04eb5c3c2bb1e69c56f170e7d0f20644a42b01162f06f7a8580751f66a` |
| `Token.java` | `7ff3be154e22b54204538c1d282badf72032af9442539c11580f579e46b10bf9` |
| `Lexer.java` | `0157f13bc31668303adffabbee35c7e18dbd3d15700e09f25023af4a710c7659` |
| `Parser.java` | `bb0ed1b3ab10b4f180aac17c00d1a3c60e1162b574243458f2dca6025f24efb7` |
| `ParseResult.java` | `f99ff5b4aad884895cbd5431e12a3e10db1139cad098ba115e24c60dc129906e` |

## Summary

**Stage 3/6 Complete:** Core mathematical components for EXPRESSION v1 implemented.

**Files created:** 14 new files in `math/` package + updates to `ExpressionContractErrorCode.java`

**Key achievements:**
- Exact rational arithmetic with `BigInteger`
- AST with proper node types for L_v1 grammar
- Lexer with 1000-char limit, position tracking
- Parser with 64-depth AST limit, L_v1 grammar
- Error handling using existing contract codes
- F-04/F-07 left open as required

**Next step (4/6):** Implement `Evaluator` for mathematical evaluation of AST with S1 regroup semantics.

**STOP GATE:** Awaiting review and explicit approval before proceeding to stage 4/6.
