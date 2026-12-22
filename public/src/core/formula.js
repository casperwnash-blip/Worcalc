const TOKEN_LIMIT = 256;
const EXPRESSION_LIMIT = 400;
const IDENTIFIER = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;

function tokenize(expression) {
  const source = String(expression ?? '').trim();
  if (!source || source.length > EXPRESSION_LIMIT) throw new Error(`Formula must contain 1–${EXPRESSION_LIMIT} characters.`);
  const tokens = [];
  let index = 0;
  while (index < source.length) {
    if (/\s/.test(source[index])) { index++; continue; }
    const rest = source.slice(index);
    const number = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i);
    if (number) { tokens.push({ type: 'number', value: Number(number[0]) }); index += number[0].length; continue; }
    const name = rest.match(/^[A-Za-z][A-Za-z0-9_]{0,31}/);
    if (name) { tokens.push({ type: 'name', value: name[0] }); index += name[0].length; continue; }
    const op = source[index];
    if ('+-*/%^()'.includes(op)) { tokens.push({ type: 'op', value: op }); index++; continue; }
    throw new Error(`Unexpected character “${op}” in formula.`);
  }
  if (tokens.length > TOKEN_LIMIT) throw new Error(`Formula is too complex (maximum ${TOKEN_LIMIT} tokens).`);
  return tokens;
}

export function parseFormula(expression, variableNames = []) {
  const tokens = tokenize(expression);
  const allowed = new Set(variableNames);
  let cursor = 0;
  const peek = () => tokens[cursor];
  const take = () => tokens[cursor++];
  const expect = (value) => {
    if (peek()?.value !== value) throw new Error(`Expected “${value}” in formula.`);
    return take();
  };

  function primary() {
    const token = take();
    if (!token) throw new Error('Formula ended unexpectedly.');
    if (token.type === 'number') {
      if (!Number.isFinite(token.value)) throw new Error('Formula contains a number outside the supported range.');
      return { type: 'number', value: token.value };
    }
    if (token.type === 'name') {
      if (!allowed.has(token.value)) throw new Error(`Unknown variable “${token.value}”. Add it to the input list first.`);
      return { type: 'variable', name: token.value };
    }
    if (token.value === '(') {
      const node = expressionNode();
      expect(')');
      return node;
    }
    throw new Error(`Unexpected token “${token.value}”.`);
  }

  function power() {
    const left = primary();
    if (peek()?.value === '^') {
      take();
      return { type: 'binary', op: '^', left, right: unary() };
    }
    return left;
  }

  function unary() {
    if (peek()?.value === '+' || peek()?.value === '-') {
      const op = take().value;
      return { type: 'unary', op, value: unary() };
    }
    return power();
  }

  function term() {
    let node = unary();
    while (['*', '/', '%'].includes(peek()?.value)) {
      const op = take().value;
      node = { type: 'binary', op, left: node, right: unary() };
    }
    return node;
  }

  function expressionNode() {
    let node = term();
    while (['+', '-'].includes(peek()?.value)) {
      const op = take().value;
      node = { type: 'binary', op, left: node, right: term() };
    }
    return node;
  }

  const ast = expressionNode();
  if (cursor !== tokens.length) throw new Error(`Unexpected token “${peek().value}”.`);
  return ast;
}

function evaluateNode(node, values) {
  if (node.type === 'number') return node.value;
  if (node.type === 'variable') {
    if (!Object.hasOwn(values, node.name)) throw new Error(`No value was provided for “${node.name}”.`);
    const value = Number(values[node.name]);
    if (!Number.isFinite(value)) throw new Error(`“${node.name}” must be a valid number.`);
    return value;
  }
  if (node.type === 'unary') {
    const value = evaluateNode(node.value, values);
    return node.op === '-' ? -value : value;
  }
  const left = evaluateNode(node.left, values);
  const right = evaluateNode(node.right, values);
  if ((node.op === '/' || node.op === '%') && right === 0) throw new Error('Division by zero is not allowed.');
  const result = ({
    '+': () => left + right,
    '-': () => left - right,
    '*': () => left * right,
    '/': () => left / right,
    '%': () => left % right,
    '^': () => left ** right
  })[node.op]();
  if (!Number.isFinite(result)) throw new Error('This formula produces a result outside the supported numeric range.');
  return result;
}

export function evaluateFormula(expression, values) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('Provide a named set of numeric inputs.');
  const names = Object.keys(values);
  if (names.some((name) => !IDENTIFIER.test(name))) throw new Error('Variable names must begin with a letter and contain only letters, numbers or underscores.');
  const ast = parseFormula(expression, names);
  return evaluateNode(ast, values);
}

export function validateVariableDefinitions(fields) {
  if (!Array.isArray(fields) || fields.length < 1 || fields.length > 12) throw new Error('Define between 1 and 12 numeric inputs.');
  const seen = new Set();
  return fields.map((field) => {
    const key = String(field.key ?? '').trim();
    const label = String(field.label ?? '').trim().slice(0, 60);
    if (String(field.value ?? '').trim() === '') throw new Error(`Add a numeric default for “${key}”.`);
    const value = Number(field.value);
    if (!IDENTIFIER.test(key) || ['__proto__', 'constructor', 'prototype'].includes(key)) throw new Error(`“${key}” is not a safe variable name. Use a letter followed by letters, numbers or underscores.`);
    if (seen.has(key)) throw new Error(`The variable “${key}” is listed more than once.`);
    if (!label) throw new Error(`Add a label for “${key}”.`);
    if (!Number.isFinite(value) || Math.abs(value) > 1e12) throw new Error(`The default for “${key}” must be a number between −1 trillion and 1 trillion.`);
    seen.add(key);
    return { key, label, value };
  });
}
