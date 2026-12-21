/*
 * Excel Reconciliation v1 — comparison engine.
 * Plain classic browser script and Node CommonJS module (IIFE).
 * API: globalThis.ReconEngine = { reconcile, parseAmount }; module.exports is the same object.
 * No DOM, no I/O, no side effects on inputs. All money math is done in integer cents.
 */
(function (root) {
  'use strict';

  var STATUS = Object.freeze({
    MISSING_ID: 'missing_id',
    INVALID_AMOUNT: 'invalid_amount',
    DUPLICATE: 'duplicate',
    LEFT_ONLY: 'left_only',
    RIGHT_ONLY: 'right_only',
    MISMATCH: 'mismatch',
    MATCH: 'match'
  });

  // Whitespace that may appear around a value or inside it as a thousands separator.
  var SPACE_CLASS = '[ \\u00A0\\u202F\\u2009]';
  var SPACE_RE = new RegExp(SPACE_CLASS, 'g');

  // One optional currency marker, before or after the number (single currency assumed).
  var CURRENCY_PREFIX_RE = /^(?:\$|€|£|₺|TL|TRY|USD|EUR|GBP)\s*/i;
  var CURRENCY_SUFFIX_RE = /\s*(?:\$|€|£|₺|TL|TRY|USD|EUR|GBP)$/i;

  // Numeric core patterns per decimal mode. Groups are either absent or strictly 3 digits,
  // with one consistent separator. Fraction is 1–2 digits. No leading/trailing decimal mark.
  function buildCoreRe(groupSep, decimalSep) {
    var plain = '\\d+';
    var grouped = '\\d{1,3}(?:' + groupSep + '\\d{3})+';
    return new RegExp('^(' + plain + '|' + grouped + ')(?:' + decimalSep + '(\\d{1,2}))?$');
  }

  var CORE = {
    '.': [buildCoreRe(',', '\\.'), buildCoreRe(SPACE_CLASS, '\\.')],
    ',': [buildCoreRe('\\.', ','), buildCoreRe(SPACE_CLASS, ',')]
  };

  function toCents(intDigits, fracDigits, negative) {
    var digits = intDigits.replace(/^0+(?=\d)/, '');
    if (digits.length > 16) return null;
    var frac = fracDigits ? Number(fracDigits.length === 1 ? fracDigits + '0' : fracDigits) : 0;
    var cents = Number(digits) * 100 + frac;
    if (!Number.isSafeInteger(cents)) return null;
    if (cents === 0) return 0; // never return -0
    return negative ? -cents : cents;
  }

  // Above 2^44 a double's spacing exceeds half a cent, so distinct cent values can collapse
  // (e.g. 90071992547409.91 === 90071992547409.9). Refuse such numbers; strings keep full range.
  var MAX_EXACT_NUMBER = 17592186044416; // 2^44

  function parseNumber(value) {
    if (!Number.isFinite(value)) return null;
    if (Math.abs(value) >= MAX_EXACT_NUMBER) return null;
    var s = String(Math.abs(value));
    if (/e/i.test(s)) return null; // very large/small numbers: refuse rather than guess
    var m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
    if (!m) return null; // more than 2 decimals
    return toCents(m[1], m[2], value < 0);
  }

  function parseString(value, decimal) {
    var s = value.trim();
    if (!s) return null;

    var negative = false;
    if (s.charAt(0) === '(' && s.charAt(s.length - 1) === ')') {
      negative = true;
      s = s.slice(1, -1).trim();
    }
    if (s.charAt(0) === '-' || s.charAt(0) === '\u2212') {
      if (negative) return null; // "(-12)" — double negative is ambiguous
      negative = true;
      s = s.slice(1).trim();
    }

    var hadPrefix = CURRENCY_PREFIX_RE.test(s);
    if (hadPrefix) s = s.replace(CURRENCY_PREFIX_RE, '');
    if (CURRENCY_SUFFIX_RE.test(s)) {
      if (hadPrefix) return null; // two currency markers
      s = s.replace(CURRENCY_SUFFIX_RE, '');
    }
    // Allow "$-12.30" (sign after a prefix currency marker), but only once.
    if (hadPrefix && (s.charAt(0) === '-' || s.charAt(0) === '\u2212')) {
      if (negative) return null;
      negative = true;
      s = s.slice(1);
    }

    if (!s || !/^\d/.test(s)) return null; // empty, symbol only, leading separator, stray sign

    var patterns = CORE[decimal];
    for (var i = 0; i < patterns.length; i++) {
      var m = patterns[i].exec(s);
      if (m) {
        var intDigits = m[1].replace(/[^\d]/g, '');
        return toCents(intDigits, m[2], negative);
      }
    }
    return null;
  }

  /**
   * Parse an amount to integer cents, or null if invalid / ambiguous.
   * @param {string|number|null|undefined} value
   * @param {'.'|','} [decimal='.']
   * @returns {number|null}
   */
  function parseAmount(value, decimal) {
    if (decimal === undefined) decimal = '.';
    if (decimal !== '.' && decimal !== ',') {
      throw new TypeError("decimal must be '.' or ','");
    }
    if (typeof value === 'number') return parseNumber(value);
    if (typeof value === 'string') return parseString(value, decimal);
    return null;
  }

  function normalizeKey(id, caseSensitive) {
    var s;
    if (typeof id === 'string') s = id;
    else if (typeof id === 'number' && Number.isFinite(id)) s = String(id);
    else return '';
    s = s.normalize('NFC').trim();
    return caseSensitive ? s : s.toLowerCase();
  }

  function readOptions(options) {
    var o = options == null ? {} : options;
    if (typeof o !== 'object') throw new TypeError('options must be an object');
    var decimal = o.decimal === undefined ? '.' : o.decimal;
    if (decimal !== '.' && decimal !== ',') throw new TypeError("options.decimal must be '.' or ','");
    var tolerance = o.tolerance === undefined ? 0 : o.tolerance;
    if (!Number.isSafeInteger(tolerance) || tolerance < 0) {
      throw new TypeError('options.tolerance must be a non-negative integer number of cents');
    }
    return { decimal: decimal, caseSensitive: o.caseSensitive === true, tolerance: tolerance };
  }

  // Sum of cents for one side: null if the side is empty, any amount is invalid, or the sum is unsafe.
  function sideTotal(cents) {
    if (cents.length === 0) return null;
    var total = 0;
    for (var i = 0; i < cents.length; i++) {
      if (cents[i] === null) return null;
      total += cents[i];
      if (!Number.isSafeInteger(total)) return null;
    }
    return total;
  }

  function hasNull(arr) {
    for (var i = 0; i < arr.length; i++) if (arr[i] === null) return true;
    return false;
  }

  function finish(group, tolerance) {
    var leftCents = sideTotal(group.lc);
    var rightCents = sideTotal(group.rc);
    var deltaCents = leftCents === null || rightCents === null ? null : leftCents - rightCents;
    var overflow = false;
    if (deltaCents !== null && !Number.isSafeInteger(deltaCents)) {
      deltaCents = null;
      overflow = true;
    }
    // A side whose amounts all parsed but whose total is unsafe also counts as invalid.
    var leftBad = group.left.length > 0 && leftCents === null;
    var rightBad = group.right.length > 0 && rightCents === null;

    var status;
    if (group.key === '') status = STATUS.MISSING_ID;
    else if (hasNull(group.lc) || hasNull(group.rc) || leftBad || rightBad || overflow) status = STATUS.INVALID_AMOUNT;
    else if (group.left.length > 1 || group.right.length > 1) status = STATUS.DUPLICATE;
    else if (group.right.length === 0) status = STATUS.LEFT_ONLY;
    else if (group.left.length === 0) status = STATUS.RIGHT_ONLY;
    else status = Math.abs(deltaCents) <= tolerance ? STATUS.MATCH : STATUS.MISMATCH;

    return {
      key: group.key,
      status: status,
      left: group.left,
      right: group.right,
      leftCents: leftCents,
      rightCents: rightCents,
      deltaCents: deltaCents
    };
  }

  /**
   * Reconcile two record arrays by normalized id.
   * @param {Array<{row:number,id:(string|number|null),amount:(string|number|null)}>} left
   * @param {Array<{row:number,id:(string|number|null),amount:(string|number|null)}>} right
   * @param {{decimal?:'.'|',',caseSensitive?:boolean,tolerance?:number}} [options]
   * @returns {Array<{key:string,status:string,left:Array,right:Array,leftCents:(number|null),rightCents:(number|null),deltaCents:(number|null)}>}
   */
  function reconcile(left, right, options) {
    if (!Array.isArray(left) || !Array.isArray(right)) {
      throw new TypeError('left and right must be arrays');
    }
    var opts = readOptions(options);
    var groups = new Map();
    var order = []; // groups in first-seen order; blank-id rows get their own group each

    function add(record, side) {
      var rec = record == null ? {} : record;
      var key = normalizeKey(rec.id, opts.caseSensitive);
      var cents = parseAmount(rec.amount, opts.decimal);
      var group;
      if (key === '') {
        group = { key: '', left: [], right: [], lc: [], rc: [] };
        order.push(group);
      } else {
        group = groups.get(key);
        if (!group) {
          group = { key: key, left: [], right: [], lc: [], rc: [] };
          groups.set(key, group);
          order.push(group);
        }
      }
      if (side === 'left') {
        group.left.push(record);
        group.lc.push(cents);
      } else {
        group.right.push(record);
        group.rc.push(cents);
      }
    }

    for (var i = 0; i < left.length; i++) add(left[i], 'left');
    for (var j = 0; j < right.length; j++) add(right[j], 'right');

    var result = new Array(order.length);
    for (var k = 0; k < order.length; k++) result[k] = finish(order[k], opts.tolerance);
    return result;
  }

  var api = Object.freeze({ reconcile: reconcile, parseAmount: parseAmount });
  root.ReconEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
