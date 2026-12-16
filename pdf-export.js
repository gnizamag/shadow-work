(function (globalScope) {
  'use strict';

  var WINANSI_SPECIAL = {
    0x20ac: 0x80, // €
    0x201a: 0x82, // ‚
    0x0192: 0x83, // ƒ
    0x201e: 0x84, // „
    0x2026: 0x85, // …
    0x2020: 0x86, // †
    0x2021: 0x87, // ‡
    0x02c6: 0x88, // ˆ
    0x2030: 0x89, // ‰
    0x0160: 0x8a, // Š
    0x2039: 0x8b, // ‹
    0x0152: 0x8c, // Œ
    0x017d: 0x8e, // Ž
    0x2018: 0x91, // ‘
    0x2019: 0x92, // ’
    0x201c: 0x93, // “
    0x201d: 0x94, // ”
    0x2022: 0x95, // •
    0x2013: 0x96, // –
    0x2014: 0x97, // —
    0x02dc: 0x98, // ˜
    0x2122: 0x99, // ™
    0x0161: 0x9a, // š
    0x203a: 0x9b, // ›
    0x0153: 0x9c, // œ
    0x017e: 0x9e, // ž
    0x0178: 0x9f, // Ÿ
  };

  // Approximate character widths (in 1/1000 em) for standard PDF Helvetica.
  var HELVETICA_WIDTHS = {
    ' ': 278, '!': 278, '"': 355, '#': 556, '$': 556, '%': 889, '&': 667, "'": 191,
    '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278,
    '0': 556, '1': 556, '2': 556, '3': 556, '4': 556, '5': 556, '6': 556, '7': 556,
    '8': 556, '9': 556, ':': 278, ';': 278, '<': 584, '=': 584, '>': 584, '?': 556,
    '@': 1015, 'A': 667, 'B': 667, 'C': 722, 'D': 722, 'E': 667, 'F': 611, 'G': 778,
    'H': 722, 'I': 278, 'J': 500, 'K': 667, 'L': 556, 'M': 833, 'N': 722, 'O': 778,
    'P': 667, 'Q': 778, 'R': 722, 'S': 667, 'T': 611, 'U': 722, 'V': 667, 'W': 944,
    'X': 667, 'Y': 667, 'Z': 611, '[': 278, '\\': 278, ']': 278, '^': 469, '_': 556,
    '`': 333, 'a': 556, 'b': 556, 'c': 500, 'd': 556, 'e': 556, 'f': 278, 'g': 556,
    'h': 556, 'i': 222, 'j': 222, 'k': 500, 'l': 222, 'm': 833, 'n': 556, 'o': 556,
    'p': 556, 'q': 556, 'r': 333, 's': 500, 't': 278, 'u': 556, 'v': 500, 'w': 722,
    'x': 500, 'y': 500, 'z': 500, '{': 334, '|': 260, '}': 334, '~': 584,
    '\u00a1': 333, '\u00bf': 611, '\u00b7': 278, '\u2022': 350, '\u2013': 556, '\u2014': 1000,
    '\u2018': 222, '\u2019': 222, '\u201c': 333, '\u201d': 333, '\u2026': 1000,
    '\u00e1': 556, '\u00e9': 556, '\u00ed': 278, '\u00f3': 556, '\u00fa': 556, '\u00fc': 556, '\u00f1': 556,
    '\u00c1': 667, '\u00c9': 667, '\u00cd': 278, '\u00d3': 778, '\u00da': 722, '\u00dc': 722, '\u00d1': 722,
  };

  function normalizeTextForPDF(str) {
    if (!str) return '';
    return String(str)
      .replace(/\r\n?/g, '\n')
      .replace(/\t/g, '  ')
      .replace(/\u2192/g, '->')
      .replace(/\u2190/g, '<-')
      .replace(/\u2194/g, '<->')
      .replace(/\u00a0/g, ' ')
      .replace(/[\u200b-\u200d\ufeff\ufe0e\ufe0f]/g, '');
  }

  function toWinAnsiBytes(str) {
    var normalized = normalizeTextForPDF(str);
    var bytes = [];
    for (var i = 0; i < normalized.length; i++) {
      var code = normalized.charCodeAt(i);
      // Skip surrogate pairs (e.g. emojis) gracefully
      if (code >= 0xd800 && code <= 0xdbff) {
        if (i + 1 < normalized.length) {
          var next = normalized.charCodeAt(i + 1);
          if (next >= 0xdc00 && next <= 0xdfff) {
            i++;
          }
        }
        continue;
      }
      if (code >= 0x20 && code <= 0x7e) {
        bytes.push(code);
      } else if (code >= 0xa0 && code <= 0xff) {
        bytes.push(code);
      } else if (WINANSI_SPECIAL[code] !== undefined) {
        bytes.push(WINANSI_SPECIAL[code]);
      } else if (code === 0x0a) {
        bytes.push(0x20);
      } else {
        // Ignore unknown symbols rather than breaking PDF encoding
        bytes.push(0x20);
      }
    }
    return bytes;
  }

  function encodePdfString(str) {
    var bytes = toWinAnsiBytes(str);
    var out = '(';
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      if (b === 0x28 || b === 0x29 || b === 0x5c) {
        out += '\\' + String.fromCharCode(b);
      } else if (b >= 0x20 && b <= 0x7e) {
        out += String.fromCharCode(b);
      } else {
        var oct = b.toString(8);
        while (oct.length < 3) oct = '0' + oct;
        out += '\\' + oct;
      }
    }
    out += ')';
    return out;
  }

  function measureTextWidth(str, fontSize, isBold) {
    var scale = isBold ? 1.07 : 1.0;
    var clean = normalizeTextForPDF(str);
    var total = 0;
    for (var i = 0; i < clean.length; i++) {
      var ch = clean.charAt(i);
      var w = HELVETICA_WIDTHS[ch];
      if (w === undefined) {
        var code = clean.charCodeAt(i);
        if (code >= 0xd800 && code <= 0xdfff) {
          w = 0;
        } else {
          w = 556;
        }
      }
      total += w;
    }
    return (total * scale * fontSize) / 1000;
  }

  function wrapParagraph(paragraph, maxWidth, fontSize, isBold) {
    var clean = normalizeTextForPDF(paragraph).trimEnd();
    if (!clean) return [''];
    var words = clean.split(/\s+/);
    var lines = [];
    var current = '';

    for (var i = 0; i < words.length; i++) {
      var word = words[i];
      if (!word) continue;
      var candidate = current ? current + ' ' + word : word;
      if (measureTextWidth(candidate, fontSize, isBold) <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = '';
        }
        // Break extra-long word if needed
        if (measureTextWidth(word, fontSize, isBold) <= maxWidth) {
          current = word;
        } else {
          var chunk = '';
          for (var j = 0; j < word.length; j++) {
            var ch = word.charAt(j);
            if (measureTextWidth(chunk + ch, fontSize, isBold) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current) {
      lines.push(current);
    }
    return lines.length ? lines : [''];
  }

  function wrapMultilineText(text, maxWidth, fontSize, isBold) {
    var normalized = normalizeTextForPDF(text);
    var paragraphs = normalized.split('\n');
    var allLines = [];
    for (var i = 0; i < paragraphs.length; i++) {
      var wrapped = wrapParagraph(paragraphs[i], maxWidth, fontSize, isBold);
      for (var j = 0; j < wrapped.length; j++) {
        allLines.push(wrapped[j]);
      }
    }
    return allLines;
  }

  function formatDateEs(date) {
    var d = date || new Date();
    try {
      return d.toLocaleDateString('es-ES', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch (_err) {
      var dd = String(d.getDate()).padStart(2, '0');
      var mm = String(d.getMonth() + 1).padStart(2, '0');
      return dd + '/' + mm + '/' + d.getFullYear();
    }
  }

  function sanitizeFilenamePart(str) {
    return String(str || 'reflexiones')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase() || 'reflexiones';
  }

  function generatePDFBytes(options) {
    var opts = options || {};
    var data = opts.data || globalScope.SHADOW_WORK_DATA;
    if (!data || !data.sections) {
      throw new Error('Missing SHADOW_WORK_DATA for PDF export');
    }
    var answers = opts.answers || {};
    var userName = (opts.userName || '').trim();
    var scope = opts.scope || 'answered'; // 'answered' | 'all' | 'flagged'
    var exportDate = opts.date || new Date();

    // A4 dimensions in points
    var PAGE_W = 595.28;
    var PAGE_H = 841.89;
    var MARGIN_X = 52;
    var TOP_Y = PAGE_H - 54;
    var BOTTOM_Y = 58;
    var CONTENT_W = PAGE_W - MARGIN_X * 2;

    var pages = [];
    var currentCmds = [];
    var y = TOP_Y;

    function newPage() {
      if (currentCmds.length > 0) {
        pages.push(currentCmds);
      }
      currentCmds = [];
      y = TOP_Y;
    }

    function ensureSpace(neededHeight) {
      if (y - neededHeight < BOTTOM_Y) {
        newPage();
      }
    }

    function pushColor(r, g, b) {
      currentCmds.push(r.toFixed(3) + ' ' + g.toFixed(3) + ' ' + b.toFixed(3) + ' rg');
    }

    function pushStrokeColor(r, g, b) {
      currentCmds.push(r.toFixed(3) + ' ' + g.toFixed(3) + ' ' + b.toFixed(3) + ' RG');
    }

    function drawTextLine(fontKey, fontSize, x, posY, text) {
      currentCmds.push(
        'BT /' +
          fontKey +
          ' ' +
          fontSize.toFixed(1) +
          ' Tf 1 0 0 1 ' +
          x.toFixed(2) +
          ' ' +
          posY.toFixed(2) +
          ' Tm ' +
          encodePdfString(text) +
          ' Tj ET'
      );
    }

    function drawLine(x1, y1, x2, y2, width) {
      currentCmds.push((width || 0.7).toFixed(2) + ' w');
      currentCmds.push(
        x1.toFixed(2) + ' ' + y1.toFixed(2) + ' m ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + ' l S'
      );
    }

    function drawRectFill(x, rectY, w, h, r, g, b) {
      pushColor(r, g, b);
      currentCmds.push(
        x.toFixed(2) + ' ' + rectY.toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re f'
      );
    }

    // Count questions matching scope
    var totalAnswered = 0;
    var totalFlagged = 0;
    var filteredSections = [];

    for (var sIdx = 0; sIdx < data.sections.length; sIdx++) {
      var section = data.sections[sIdx];
      var items = [];
      for (var qIdx = 0; qIdx < section.questions.length; qIdx++) {
        var q = section.questions[qIdx];
        var entry = answers[q.id] || {};
        var ansText = (entry.text || '').trim();
        var isFlagged = Boolean(entry.flagged);
        if (ansText) totalAnswered++;
        if (isFlagged) totalFlagged++;

        var include =
          scope === 'all' ||
          (scope === 'answered' && ansText.length > 0) ||
          (scope === 'flagged' && isFlagged);

        if (include) {
          items.push({
            question: q,
            answerText: entry.text || '',
            flagged: isFlagged,
            updatedAt: entry.updatedAt || null,
          });
        }
      }
      if (items.length > 0) {
        filteredSections.push({
          section: section,
          items: items,
        });
      }
    }

    // Page 1 header card
    var headerBoxH = 92;
    drawRectFill(MARGIN_X, y - headerBoxH + 14, CONTENT_W, headerBoxH, 0.965, 0.949, 0.929);
    pushStrokeColor(0.84, 0.79, 0.74);
    currentCmds.push('0.8 w');
    currentCmds.push(
      MARGIN_X.toFixed(2) +
        ' ' +
        (y - headerBoxH + 14).toFixed(2) +
        ' ' +
        CONTENT_W.toFixed(2) +
        ' ' +
        headerBoxH.toFixed(2) +
        ' re S'
    );

    pushColor(0.169, 0.149, 0.137);
    drawTextLine('F2', 20, MARGIN_X + 16, y - 10, 'Shadow Work — Mis Reflexiones');

    pushColor(0.42, 0.37, 0.33);
    var subtitleLine =
      (userName ? 'Paciente / Participante: ' + userName + '   |   ' : '') +
      'Fecha: ' +
      formatDateEs(exportDate);
    drawTextLine('F1', 10, MARGIN_X + 16, y - 32, subtitleLine);

    drawTextLine(
      'F1',
      9.5,
      MARGIN_X + 16,
      y - 47,
      data.meta.specialist + '  •  ' + data.meta.organization
    );

    var summaryLabel =
      totalAnswered +
      ' de ' +
      data.meta.totalQuestions +
      ' preguntas respondidas' +
      (totalFlagged > 0 ? '   •   ' + totalFlagged + ' marcada(s) para sesión' : '');
    pushColor(0.549, 0.427, 0.353);
    drawTextLine('F2', 9.5, MARGIN_X + 16, y - 64, summaryLabel);

    y -= headerBoxH + 10;

    if (filteredSections.length === 0) {
      ensureSpace(40);
      pushColor(0.4, 0.36, 0.33);
      drawTextLine(
        'F3',
        11,
        MARGIN_X,
        y - 12,
        'Aún no hay preguntas que coincidan con el filtro seleccionado para exportar.'
      );
    } else {
      for (var fsIdx = 0; fsIdx < filteredSections.length; fsIdx++) {
        var group = filteredSections[fsIdx];
        var sec = group.section;

        // Ensure room for section header + at least the start of the first question
        ensureSpace(78);
        if (fsIdx > 0) {
          y -= 10;
        }

        // Section banner
        pushColor(0.549, 0.427, 0.353);
        drawTextLine(
          'F2',
          9,
          MARGIN_X,
          y,
          'BLOQUE ' + sec.number + (sec.subtitle ? '  —  ' + sec.subtitle.toUpperCase() : '')
        );
        y -= 16;

        pushColor(0.169, 0.149, 0.137);
        drawTextLine('F2', 13.5, MARGIN_X, y, sec.title);
        y -= 7;

        pushStrokeColor(0.83, 0.78, 0.73);
        drawLine(MARGIN_X, y, MARGIN_X + CONTENT_W, y, 0.8);
        y -= 16;

        for (var itIdx = 0; itIdx < group.items.length; itIdx++) {
          var item = group.items[itIdx];
          var qObj = item.question;
          var qText = qObj.number + '. ' + qObj.text;
          var qLines = wrapMultilineText(qText, CONTENT_W, 10.5, true);

          var ansRaw = (item.answerText || '').trim();
          var ansLines = ansRaw
            ? wrapMultilineText(ansRaw, CONTENT_W - 12, 10.2, false)
            : ['(Sin respuesta escrita aún)'];

          var blockMinHeight = qLines.length * 14 + (item.flagged ? 14 : 0) + Math.min(ansLines.length, 2) * 14 + 14;
          ensureSpace(blockMinHeight);

          // Draw question lines
          pushColor(0.169, 0.149, 0.137);
          for (var ql = 0; ql < qLines.length; ql++) {
            ensureSpace(15);
            drawTextLine('F2', 10.5, MARGIN_X, y, qLines[ql]);
            y -= 14;
          }

          if (qObj.hint) {
            ensureSpace(13);
            pushColor(0.45, 0.41, 0.38);
            drawTextLine('F3', 9, MARGIN_X + 10, y, '(' + qObj.hint + ')');
            y -= 13;
          }

          if (item.flagged) {
            ensureSpace(14);
            pushColor(0.549, 0.427, 0.353);
            drawTextLine('F2', 8.5, MARGIN_X + 10, y, '[Marcada para comentar en sesión]');
            y -= 13;
          }

          y -= 2;

          // Draw left accent bar & answer lines
          if (ansRaw) {
            pushColor(0.22, 0.20, 0.19);
          } else {
            pushColor(0.58, 0.54, 0.50);
          }

          for (var al = 0; al < ansLines.length; al++) {
            ensureSpace(15);
            var lineText = ansLines[al];
            if (lineText !== '') {
              pushStrokeColor(0.86, 0.82, 0.77);
              drawLine(MARGIN_X + 4, y - 3, MARGIN_X + 4, y + 9, 1.4);
              drawTextLine(ansRaw ? 'F1' : 'F3', 10.2, MARGIN_X + 12, y, lineText);
            }
            y -= 14;
          }

          y -= 11;
        }
      }
    }

    if (currentCmds.length > 0) {
      pages.push(currentCmds);
    }

    // Append subtle footer to every page
    var totalPages = pages.length;
    for (var p = 0; p < totalPages; p++) {
      var cmds = pages[p];
      cmds.push('0.82 0.78 0.74 RG 0.5 w');
      cmds.push(
        MARGIN_X.toFixed(2) + ' 40.00 m ' + (MARGIN_X + CONTENT_W).toFixed(2) + ' 40.00 l S'
      );
      cmds.push('0.50 0.46 0.42 rg');
      var footerLeft =
        'Shadow Work' + (userName ? ' · ' + userName : '') + ' · Documento confidencial';
      var footerRight = 'Página ' + (p + 1) + ' de ' + totalPages;
      var rightW = measureTextWidth(footerRight, 8.5, false);
      cmds.push(
        'BT /F1 8.5 Tf 1 0 0 1 ' +
          MARGIN_X.toFixed(2) +
          ' 27.00 Tm ' +
          encodePdfString(footerLeft) +
          ' Tj ET'
      );
      cmds.push(
        'BT /F1 8.5 Tf 1 0 0 1 ' +
          (MARGIN_X + CONTENT_W - rightW).toFixed(2) +
          ' 27.00 Tm ' +
          encodePdfString(footerRight) +
          ' Tj ET'
      );
    }

    // Build PDF objects (pure ASCII)
    var objects = [];
    // 1: Catalog
    // 2: Pages
    // 3: Helvetica
    // 4: Helvetica-Bold
    // 5: Helvetica-Oblique
    objects.push('<< /Type /Catalog /Pages 2 0 R >>');

    var pageObjNums = [];
    var nextObjNum = 6;
    for (var i = 0; i < totalPages; i++) {
      pageObjNums.push(nextObjNum);
      nextObjNum += 2; // page + content stream
    }

    objects.push(
      '<< /Type /Pages /Kids [' +
        pageObjNums.map(function (n) { return n + ' 0 R'; }).join(' ') +
        '] /Count ' +
        totalPages +
        ' >>'
    );
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');

    for (var k = 0; k < totalPages; k++) {
      var pageNum = pageObjNums[k];
      var contentNum = pageNum + 1;
      var streamBody = pages[k].join('\n');
      objects.push(
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
          PAGE_W.toFixed(2) +
          ' ' +
          PAGE_H.toFixed(2) +
          '] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ' +
          contentNum +
          ' 0 R >>'
      );
      objects.push(
        '<< /Length ' + streamBody.length + ' >>\nstream\n' + streamBody + '\nendstream'
      );
    }

    var chunks = ['%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'];
    // Because header comment has 4 high bytes, track exact byte length!
    var byteLength = 15; // '%PDF-1.4\n%' (10) + 4 bytes + '\n' (1) = 15
    var offsets = [0];

    for (var o = 0; o < objects.length; o++) {
      offsets.push(byteLength);
      var objStr = (o + 1) + ' 0 obj\n' + objects[o] + '\nendobj\n';
      chunks.push(objStr);
      byteLength += objStr.length;
    }

    var xrefOffset = byteLength;
    var xrefLines = ['xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n'];
    for (var x = 1; x <= objects.length; x++) {
      var offStr = String(offsets[x]);
      while (offStr.length < 10) offStr = '0' + offStr;
      xrefLines.push(offStr + ' 00000 n \n');
    }

    var trailer =
      'trailer\n<< /Size ' +
      (objects.length + 1) +
      ' /Root 1 0 R >>\nstartxref\n' +
      xrefOffset +
      '\n%%EOF\n';

    var fullAsciiTail = xrefLines.join('') + trailer;
    chunks.push(fullAsciiTail);
    byteLength += fullAsciiTail.length;

    var result = new Uint8Array(byteLength);
    var pos = 0;

    // Write header manually so high bytes are exact
    var headerAscii = '%PDF-1.4\n%';
    for (var h = 0; h < headerAscii.length; h++) {
      result[pos++] = headerAscii.charCodeAt(h);
    }
    result[pos++] = 0xe2;
    result[pos++] = 0xe3;
    result[pos++] = 0xcf;
    result[pos++] = 0xd3;
    result[pos++] = 0x0a;

    for (var c = 1; c < chunks.length; c++) {
      var str = chunks[c];
      for (var s = 0; s < str.length; s++) {
        result[pos++] = str.charCodeAt(s) & 0xff;
      }
    }

    return {
      bytes: result,
      pageCount: totalPages,
      answeredCount: totalAnswered,
      flaggedCount: totalFlagged,
      filename:
        'Shadow_Work_' +
        sanitizeFilenamePart(userName || 'Mis_Reflexiones') +
        '_' +
        exportDate.toISOString().slice(0, 10) +
        '.pdf',
    };
  }

  function generate(options) {
    var out = generatePDFBytes(options);
    var blob = new Blob([out.bytes], { type: 'application/pdf' });
    return {
      blob: blob,
      bytes: out.bytes,
      filename: out.filename,
      pageCount: out.pageCount,
      answeredCount: out.answeredCount,
      flaggedCount: out.flaggedCount,
    };
  }

  async function shareOrDownloadPDF(options) {
    var pdfResult = generate(options);
    var file = null;
    if (typeof File !== 'undefined') {
      try {
        file = new File([pdfResult.blob], pdfResult.filename, {
          type: 'application/pdf',
        });
      } catch (_e) {
        file = null;
      }
    }

    if (
      file &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function'
    ) {
      try {
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'Shadow Work — Mis Reflexiones',
            text: 'Respuestas de Shadow Work',
          });
          return { method: 'share', result: pdfResult };
        }
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { method: 'cancelled', result: pdfResult };
        }
        // Fall back to direct download below
      }
    }

    var url = URL.createObjectURL(pdfResult.blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = pdfResult.filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1500);

    return { method: 'download', result: pdfResult };
  }

  var api = {
    generatePDFBytes: generatePDFBytes,
    generate: generate,
    shareOrDownloadPDF: shareOrDownloadPDF,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    globalScope.ShadowWorkPDF = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
