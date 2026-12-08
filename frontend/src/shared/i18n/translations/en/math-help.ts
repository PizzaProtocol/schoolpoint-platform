export const mathHelp = {
  // Main title and description
  title: 'Math Editor Help',
  description: 'Understand how to write mathematical expressions in SchoolPoint.',
  
  // Short hint under the editor
  shortHint: 'Hint: for powers use ^ (e.g. x^2). Full list of notations — in help.',
  
  // Tooltip on the help icon
  openTooltip: 'Open math syntax reference',
  
  // Placeholders used in search input
  searchPlaceholder: 'Search for commands or examples',
  searchAriaLabel: 'Search for specific commands using the field above',
  
  // Popover sections
  sections: {
    // Category 1: Basic operations
    basicOperations: {
      title: 'Basic Operations',
      examples: {
        addition: { 
          title: 'Addition', 
          syntax: 'a + b', 
          preview: 'a + b', 
          description: 'Addition' 
        },
        subtraction: { 
          title: 'Subtraction', 
          syntax: 'a - b', 
          preview: 'a - b', 
          description: 'Subtraction' 
        },
        multiplication: { 
          title: 'Multiplication', 
          syntax: 'a * b', 
          preview: 'a ⋅ b', 
          description: 'Multiplication' 
        },
        division: { 
          title: 'Division', 
          syntax: 'a / b', 
          preview: 'a / b', 
          description: 'Division' 
        },
        parentheses: { 
          title: 'Parentheses and grouping', 
          syntax: '(a + b) * c', 
          preview: '(a + b)c', 
          description: 'Parentheses and grouping' 
        },
        negative: { 
          title: 'Negative numbers', 
          syntax: '(-2)', 
          preview: '(-2)', 
          description: 'Negative numbers' 
        },
        negativeNumber: { 
          title: 'Negative number', 
          syntax: '(-2)', 
          preview: '(-2)', 
          description: 'Negative number' 
        },
      },
    },
    
    // Category 2: Powers
    powers: {
      title: 'Powers',
      note: 'Symbol ^ is used for powers.',
      examples: {
        square: { 
          title: 'Square', 
          syntax: 'x^2', 
          preview: 'x^2', 
          description: 'Square' 
        },
        cube: { 
          title: 'Cube', 
          syntax: 'x^3', 
          preview: 'x^3', 
          description: 'Cube' 
        },
        genericPower: { 
          title: 'Any power', 
          syntax: 'a^n', 
          preview: 'a^n', 
          description: 'Any power' 
        },
        powerOfExpression: { 
          title: 'Power of an expression', 
          syntax: '(a + b)^2', 
          preview: '(a + b)^2', 
          description: 'Power of an expression' 
        },
        negativePower: { 
          title: 'Negative power', 
          syntax: 'a^(-2)', 
          preview: 'a^{-2}', 
          description: 'Negative power' 
        },
      },
    },
    
    // Category 3: Fractions
    fractions: {
      title: 'Fractions',
      note: 'Parentheses explicitly define numerator and denominator.',
      examples: {
        simple: { 
          title: 'Simple fraction', 
          syntax: '\\frac{a}{b}', 
          preview: '\\frac{a}{b}', 
          description: 'Simple fraction' 
        },
        fractionOfExpression: { 
          title: 'Fraction with expression in numerator', 
          syntax: '\\frac{a + b}{c}', 
          preview: '\\frac{a + b}{c}', 
          description: 'Fraction with expression in numerator' 
        },
        fractionWithExpression: { 
          title: 'Fraction with expression', 
          syntax: '\\frac{a + b}{c}', 
          preview: '\\frac{a + b}{c}', 
          description: 'Fraction with expression' 
        },
        complexFraction: { 
          title: 'Complex fraction', 
          syntax: '\\frac{a + b}{c + d}', 
          preview: '\\frac{a + b}{c + d}', 
          description: 'Fraction with expressions in numerator and denominator' 
        },
      },
    },
    
    // Category 4: Roots
    roots: {
      title: 'Roots',
      examples: {
        squareRoot: { 
          title: 'Square root', 
          syntax: '\\sqrt{x}', 
          preview: '\\sqrt{x}', 
          description: 'Square root' 
        },
        rootOfExpression: { 
          title: 'Root of an expression', 
          syntax: '\\sqrt{a + b}', 
          preview: '\\sqrt{a + b}', 
          description: 'Root of an expression' 
        },
      },
    },
    
    // Category 5: Other math constructs
    other: {
      title: 'Other Math Constructs',
      supported: {
        powersOfExpressions: { title: 'Powers with expressions (e.g. (x + y)^2)' },
        decimals: { title: 'Decimal numbers (e.g. 3.14)' },
        variables: { title: 'Variables (single letters, e.g. x, y)' },
        coefficientVariablePairs: { title: 'Coefficient-variable pairs (e.g. 2x, -3y, 12ab)' },
        implicitMultiplication: { title: 'Implicit multiplication (e.g. 2x, xy)' },
        comparisons: { title: 'Comparison operators (<, >, ≤, ≥)' },
        equality: { title: 'Equality (e.g. x = y)' },
      },
    },
  },
  
  // Popover notes and footer
  notes: {
    allExamplesMatchParser: 'All examples match the current math parser capabilities.',
    searchForCommands: 'Search for specific commands using the search field above.',
    insertExample: 'Click "Insert example" to add a ready-made construct.',
    insertCommand: 'Click "Insert" to add a command at your cursor position.',
    noMatches: 'No matching examples found.',
  },
};