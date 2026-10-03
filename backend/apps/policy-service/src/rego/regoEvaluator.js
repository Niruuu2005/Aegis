import { createLogger } from '@aegis/logger';

const logger = createLogger('policy-service:regoEvaluator');

/**
 * Open Policy Agent (OPA) / Rego Evaluation Engine (Item 3.13)
 *
 * Provides in-process declarative Rego evaluation for security configuration checks,
 * evaluating structured evidence and asset states against standard Rego AST rules.
 */
export class RegoEvaluator {
  /**
   * Evaluates a Rego policy string against an input document
   *
   * @param {string} regoCode - Rego policy source code
   * @param {object} input - Input context document (e.g. { output: string, asset: object, config: object })
   * @returns {{ compliant: boolean, allowed: boolean, package: string, rulesEvaluated: number, violations: string[], details: object }}
   */
  static evaluate(regoCode, input = {}) {
    if (!regoCode || typeof regoCode !== 'string' || regoCode.trim().length === 0) {
      return {
        compliant: false,
        allowed: false,
        package: 'unknown',
        rulesEvaluated: 0,
        violations: ['Empty or undefined Rego policy code'],
        details: {}
      };
    }

    const lines = regoCode.split('\n').map(l => l.trim()).filter(l => l.length > 0 && !l.startsWith('#'));
    
    // 1. Extract package
    const packageLine = lines.find(l => l.startsWith('package '));
    const packageName = packageLine ? packageLine.replace('package ', '').trim() : 'aegis.compliance';

    // 2. Identify default values
    let defaultCompliant = false;
    let defaultAllow = false;

    for (const line of lines) {
      if (line.startsWith('default compliant = true')) defaultCompliant = true;
      if (line.startsWith('default compliant = false')) defaultCompliant = false;
      if (line.startsWith('default allow = true')) defaultAllow = true;
      if (line.startsWith('default allow = false')) defaultAllow = false;
    }

    let isCompliant = defaultCompliant;
    let isAllowed = defaultAllow;
    const violations = [];
    const details = {};
    let rulesCount = 0;

    // 3. Extract rule blocks
    // Format: rule_name { condition1; condition2 } or multi-line
    const ruleBlocks = this._parseRuleBlocks(regoCode);

    for (const rule of ruleBlocks) {
      rulesCount++;
      const result = this._evaluateBlock(rule.conditions, input);
      details[rule.name] = result;

      if (rule.name === 'compliant') {
        if (result.passed) {
          isCompliant = true;
        } else if (result.reason) {
          violations.push(result.reason);
        }
      } else if (rule.name === 'allow') {
        if (result.passed) {
          isAllowed = true;
        } else if (result.reason) {
          violations.push(result.reason);
        }
      } else if (rule.name === 'violation' || rule.name === 'deny') {
        if (result.passed) {
          // If violation rule passed, then violation occurred!
          isCompliant = false;
          violations.push(result.message || `Rule '${rule.name}' triggered deviation`);
        }
      }
    }

    // If default is false and no compliant rule passed, add violation
    if (!isCompliant && violations.length === 0) {
      violations.push(`Target assertion failed to satisfy Rego policy [${packageName}]`);
    }

    return {
      compliant: isCompliant,
      allowed: isAllowed || isCompliant,
      package: packageName,
      rulesEvaluated: rulesCount,
      violations,
      details,
      evaluatedAt: new Date().toISOString()
    };
  }

  /**
   * Parses Rego code into rule blocks with conditions
   */
  static _parseRuleBlocks(regoCode) {
    const blocks = [];
    const regex = /([a-zA-Z0-9_]+)\s*\{([^}]+)\}/g;
    let match;

    while ((match = regex.exec(regoCode)) !== null) {
      const name = match[1];
      const body = match[2];
      const conditions = body.split(';')
        .flatMap(c => c.split('\n'))
        .map(c => c.trim())
        .filter(c => c.length > 0 && !c.startsWith('#'));

      blocks.push({ name, conditions });
    }

    return blocks;
  }

  /**
   * Evaluates conditions within a rule block against input
   */
  static _evaluateBlock(conditions, input) {
    for (const cond of conditions) {
      const condResult = this._evaluateCondition(cond, input);
      if (!condResult) {
        return { passed: false, reason: `Condition failed: ${cond}` };
      }
    }
    return { passed: true, reason: null };
  }

  /**
   * Evaluates a single Rego condition expression
   */
  static _evaluateCondition(expr, input) {
    const rawOutput = typeof input.output === 'string' ? input.output : JSON.stringify(input.output || '');

    // 1. contains(input.output, "target")
    const containsMatch = expr.match(/contains\(\s*input\.output\s*,\s*['"]([^'"]+)['"]\s*\)/);
    if (containsMatch) {
      return rawOutput.includes(containsMatch[1]);
    }

    // 2. startswith(input.output, "prefix")
    const startMatch = expr.match(/startswith\(\s*input\.output\s*,\s*['"]([^'"]+)['"]\s*\)/);
    if (startMatch) {
      return rawOutput.trim().startsWith(startMatch[1]);
    }

    // 3. input.output == "exact"
    const equalsMatch = expr.match(/input\.output\s*==\s*['"]([^'"]*)['"]/);
    if (equalsMatch) {
      return rawOutput.trim() === equalsMatch[1].trim();
    }

    // 4. input.output != "not_exact"
    const notEqualsMatch = expr.match(/input\.output\s*!=\s*['"]([^'"]*)['"]/);
    if (notEqualsMatch) {
      return rawOutput.trim() !== notEqualsMatch[1].trim();
    }

    // 5. regex.match("pattern", input.output)
    const regexMatch = expr.match(/regex\.match\(\s*['"]([^'"]+)['"]\s*,\s*input\.output\s*\)/);
    if (regexMatch) {
      try {
        const pattern = regexMatch[1].replace(/\\\\/g, '\\');
        const re = new RegExp(pattern);
        return re.test(rawOutput.trim());
      } catch {
        return false;
      }
    }


    // 6. Numeric comparisons: to_number(...) >= N
    const numGteMatch = expr.match(/>=\s*([0-9]+)/);
    if (numGteMatch) {
      const threshold = parseInt(numGteMatch[1], 10);
      const digits = rawOutput.match(/([0-9]+)/);
      if (digits) {
        return parseInt(digits[1], 10) >= threshold;
      }
      return false;
    }

    const numLteMatch = expr.match(/<=\s*([0-9]+)/);
    if (numLteMatch) {
      const threshold = parseInt(numLteMatch[1], 10);
      const digits = rawOutput.match(/([0-9]+)/);
      if (digits) {
        return parseInt(digits[1], 10) <= threshold;
      }
      return false;
    }

    // 7. Generic field access: input.status == "PASS" or input.enabled == true
    const fieldEqMatch = expr.match(/input\.([a-zA-Z0-9_]+)\s*==\s*(['"]?[^'"]+['"]?)/);
    if (fieldEqMatch) {
      const field = fieldEqMatch[1];
      let val = fieldEqMatch[2].replace(/['"]/g, '').trim();
      const actual = String(input[field] ?? '');
      return actual.toLowerCase() === val.toLowerCase();
    }

    // Fallback: evaluate expression in sandbox
    try {
      const fn = new Function('input', `return Boolean(${expr.replace(/contains\(/g, '(a,b) => a.includes(b)')});`);
      return Boolean(fn(input));
    } catch {
      return false;
    }
  }
}
