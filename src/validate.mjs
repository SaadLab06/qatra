// Checks a value against the part of JSON Schema that the tools use, so the schema a model reads is also the rule
// the server enforces. The first problem comes back as a sentence the model can act on.

import { ShopError } from './errors.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function objectProblem(schema, value, path) {
  if (!isObject(value)) {
    return `${path || 'The arguments'} must be a JSON object.`;
  }
  const label = (key) => (path ? `${path}.${key}` : key);
  const allowed = Object.keys(schema.properties);
  const unknown = Object.keys(value).find((key) => !allowed.includes(key));
  if (unknown !== undefined) {
    return `${label(unknown)} is not an argument. The arguments are: ${allowed.join(', ')}.`;
  }
  for (const [key, property] of Object.entries(schema.properties)) {
    // Some models write null for an argument they leave out.
    if (value[key] === undefined || value[key] === null) {
      if (schema.required?.includes(key)) {
        return `${label(key)} is required. ${property.description}`;
      }
      continue;
    }
    const problem = problemWith(property, value[key], label(key));
    if (problem) {
      return problem;
    }
  }
  return null;
}

function arrayProblem(schema, value, path) {
  if (!Array.isArray(value) || value.length < schema.minItems || value.length > schema.maxItems) {
    return `${path} must be a list of ${schema.minItems} to ${schema.maxItems} entries.`;
  }
  for (const [index, item] of value.entries()) {
    const problem = problemWith(schema.items, item, `${path}[${index}]`);
    if (problem) {
      return problem;
    }
  }
  return null;
}

function problemWith(schema, value, path) {
  if (schema.enum) {
    return schema.enum.includes(value) ? null : `${path} must be one of: ${schema.enum.join(', ')}.`;
  }
  switch (schema.type) {
    case 'object':
      return objectProblem(schema, value, path);
    case 'array':
      return arrayProblem(schema, value, path);
    case 'boolean':
      return typeof value === 'boolean' ? null : `${path} must be true or false.`;
    case 'integer':
      return Number.isInteger(value) && value >= schema.minimum && value <= schema.maximum
        ? null
        : `${path} must be a whole number from ${schema.minimum} to ${schema.maximum}, without quotes.`;
    // A wilaya code often comes as a number, and reads the same as text.
    case 'string':
      return (typeof value === 'string' || Number.isInteger(value)) && String(value).length <= schema.maxLength
        ? null
        : `${path} must be text of at most ${schema.maxLength} characters.`;
    default:
      throw new Error(`No check for the schema type ${schema.type}`);
  }
}

export function validate(schema, value) {
  const problem = problemWith(schema, value, '');
  if (problem) {
    throw new ShopError('invalid_arguments', problem);
  }
}
