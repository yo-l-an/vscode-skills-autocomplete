'use strict';

// Allow two 255-character directory names plus the slash and plugin separator.
const maxCommandLength = 512;
// Typing / opens suggestions only after whitespace or an inline-code backtick.
const typedBoundary = /[\s`]/;
// Ctrl+Space accepts any other character, except ones that make the slash part of a word or path.
const pathCharacter = /[\w/]/;

function isBoundary(character, invoked) {
  return invoked ? !pathCharacter.test(character) : typedBoundary.test(character);
}

function slashPosition(line, cursor, { invoked = false } = {}) {
  if (!cursor) return -1;
  const offset = Math.max(0, cursor - maxCommandLength);
  const start = offset + line.slice(offset, cursor).lastIndexOf('/');
  if (start < offset || (start > 0 && !isBoundary(line[start - 1], invoked))) return -1;
  if (start + 1 === cursor) return start;
  return /^[\p{L}\p{N}_.:-]+$/u.test(line.slice(start + 1, cursor)) ? start : -1;
}

module.exports = { slashPosition };
