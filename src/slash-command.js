'use strict';

// Allow two 255-character directory names plus the slash and plugin separator.
const maxCommandLength = 512;

function slashPosition(line, cursor) {
  if (!cursor) return -1;
  const offset = Math.max(0, cursor - maxCommandLength);
  const start = offset + line.slice(offset, cursor).lastIndexOf('/');
  if (start < offset || (start > 0 && !/[\s([{"'\u00ab>]/.test(line[start - 1]))) return -1;
  if (start + 1 === cursor) return start;
  return /^[\p{L}\p{N}_.:-]+$/u.test(line.slice(start + 1, cursor)) ? start : -1;
}

module.exports = { slashPosition };
