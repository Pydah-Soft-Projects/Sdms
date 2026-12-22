const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { downloadLogo, applyPresentAcademicYearToCode } = require("./utils");

const measureSegmentsWidth = (doc, segments) => {
  let totalWidth = 0;
  segments.forEach((seg) => {
    const text =
      seg.text !== undefined && seg.text !== null ? String(seg.text) : "";
    seg.safeText = text;
    if (text.length > 0) {
      doc.font(seg.font || "Helvetica").fontSize(seg.fontSize || 12);
      let w = doc.widthOfString(text);
      if ((w === 0 || isNaN(w)) && /^ +$/.test(text)) {
        const singleSpaceW = doc.widthOfString("a a") - doc.widthOfString("aa");
        w = singleSpaceW * text.length;
      }
      seg.measuredWidth = isNaN(w) ? 0 : w;
      totalWidth += seg.measuredWidth;
    } else {
      seg.measuredWidth = 0;
    }
  });
  return isNaN(totalWidth) ? 0 : totalWidth;
};

// Wrap segments onto multiple lines so every line stays strictly inside [marginX, pageWidth - marginX]
const wrapSegmentsToWidth = (doc, segments, maxWidth) => {
  // Tokenize into words (preserving non-breaking padding spaces \u00A0) and breakable ASCII spaces
  const tokens = [];
  segments.forEach((seg) => {
    const raw =
      seg.text !== undefined && seg.text !== null ? String(seg.text) : "";
    const parts = raw.match(/[^ \t\r\n]+| +/g) || [];
    parts.forEach((part) => {
      tokens.push({ ...seg, text: part });
    });
  });

  const lines = [];
  let currentLine = [];
  let currentWidth = 0;

  const trimLineEdges = (lineSegs) => {
    const trimmed = [...lineSegs];
    while (trimmed.length > 0 && /^ +$/.test(trimmed[0].text)) {
      trimmed.shift();
    }
    while (
      trimmed.length > 0 &&
      /^ +$/.test(trimmed[trimmed.length - 1].text)
    ) {
      trimmed.pop();
    }
    return trimmed;
  };

  tokens.forEach((token) => {
    const isSpace = /^ +$/.test(token.text);
    if (currentLine.length === 0 && isSpace) {
      return;
    }

    doc.font(token.font || "Helvetica").fontSize(token.fontSize || 12);
    let tokenWidth = doc.widthOfString(token.text);
    if ((tokenWidth === 0 || isNaN(tokenWidth)) && isSpace) {
      tokenWidth = (doc.widthOfString("a a") - doc.widthOfString("aa")) * token.text.length;
    }
    tokenWidth = tokenWidth || 0;

    if (currentLine.length > 0 && currentWidth + tokenWidth > maxWidth && !isSpace) {
      const finalized = trimLineEdges(currentLine);
      if (finalized.length > 0) {
        lines.push(finalized);
      }
      currentLine = [token];
      currentWidth = tokenWidth;
    } else {
      currentLine.push(token);
      currentWidth += tokenWidth;
    }
  });

  const lastFinalized = trimLineEdges(currentLine);
  if (lastFinalized.length > 0) {
    lines.push(lastFinalized);
  }

  return lines.length > 0 ? lines : [segments.map((s) => ({ ...s }))];
};

// Draw a left-aligned or full-justified line of mixed-style segments between [startX, startX + maxWidth]
const drawJustifiedLine = (doc, y, segments, startX, maxWidth, justify = false) => {
  let totalWidth = measureSegmentsWidth(doc, segments);

  // Scale down slightly only if an unbreakable single line exceeds maxWidth
  if (totalWidth > maxWidth && totalWidth > 0) {
    const fontScale = maxWidth / totalWidth;
    segments.forEach((seg) => {
      seg.fontSize = Math.max(8, (seg.fontSize || 12) * fontScale);
    });
    totalWidth = measureSegmentsWidth(doc, segments);
  }

  let extraPerSpace = 0;
  if (justify && totalWidth < maxWidth && totalWidth >= maxWidth * 0.65) {
    const spaceCount = segments.reduce(
      (cnt, seg) => cnt + (/^ +$/.test(seg.safeText) ? 1 : 0),
      0
    );
    if (spaceCount > 0) {
      extraPerSpace = (maxWidth - totalWidth) / spaceCount;
    }
  }

  let currentX = startX;
  let ulStartX = null;
  let ulColor = "#000000";
  let ulFontSize = 12;

  const flushUnderline = (endX) => {
    if (ulStartX !== null && endX > ulStartX) {
      const underlineY = y + ulFontSize + 2;
      doc.save();
      doc
        .strokeColor(ulColor)
        .lineWidth(1)
        .moveTo(ulStartX, underlineY)
        .lineTo(endX, underlineY)
        .stroke();
      doc.restore();
    }
    ulStartX = null;
  };

  segments.forEach((seg) => {
    const text = seg.safeText;
    const isStretchSpace = /^ +$/.test(text);
    const drawWidth = seg.measuredWidth + (isStretchSpace ? extraPerSpace : 0);
    const segFontSize = seg.fontSize || 12;

    if (text.length > 0) {
      if (!isStretchSpace) {
        doc
          .font(seg.font || "Helvetica")
          .fontSize(segFontSize)
          .fillColor(seg.color || "#1E40AF");

        doc.text(text, currentX, y, {
          lineBreak: false,
          underline: false,
        });
      }

      if (seg.underline && drawWidth > 0) {
        if (ulStartX === null) {
          ulStartX = currentX;
          ulColor = seg.color || "#000000";
          ulFontSize = segFontSize;
        }
      } else {
        flushUnderline(currentX);
      }

      currentX += drawWidth;
    }
  });
  flushUnderline(currentX);
};

// Helper to draw a centered line composed of multiple segments with strict horizontal padding (Used in Study Cert)
const drawCenteredLine = (doc, y, segments, pageWidth, horizontalPadding = 40) => {
  const maxWidth = Math.max(pageWidth - horizontalPadding * 2, 100);
  let totalWidth = measureSegmentsWidth(doc, segments);

  // Scale down font slightly only if an unbreakable single line still exceeds maxWidth
  let fontScale = 1;
  if (totalWidth > maxWidth && totalWidth > 0) {
    fontScale = maxWidth / totalWidth;
    segments.forEach((seg) => {
      seg.fontSize = Math.max(8, (seg.fontSize || 12) * fontScale);
    });
    totalWidth = measureSegmentsWidth(doc, segments);
  }

  let currentX = Math.max(
    horizontalPadding,
    Math.min((pageWidth - totalWidth) / 2, pageWidth - horizontalPadding - totalWidth)
  );
  if (isNaN(currentX)) currentX = horizontalPadding;

  segments.forEach((seg) => {
    const text = seg.safeText;
    const width = seg.measuredWidth;
    const segFontSize = seg.fontSize || 12;

    if (text.length > 0) {
      doc
        .font(seg.font || "Helvetica")
        .fontSize(segFontSize)
        .fillColor(seg.color || "#1E40AF");

      doc.text(text, currentX, y, {
        lineBreak: false,
        underline: false,
      });

      if (seg.underline) {
        const underlineY = y + segFontSize + 2;
        doc.save();
        doc
          .strokeColor(seg.color || "#000000")
          .lineWidth(1)
          .moveTo(currentX, underlineY)
          .lineTo(currentX + width, underlineY)
          .stroke();
        doc.restore();
      }

      currentX += width;
    }
  });
};

/**
 * Generate Study Certificate PDF
 */
const generateStudyCertificate = async (student, request, collegeDetails, options = {}) => {
  const tempDir = os.tmpdir();
  const fileName = `study_certificate_${student.admission_number}_${Date.now()}.pdf`;
  const filePath = path.join(tempDir, fileName);

  const layout =
    options?.orientation === "portrait" || options?.orientation === "landscape"
      ? options.orientation
      : "landscape";

  const doc = new PDFDocument({
    size: "A5", // A5 as requested
    layout,
    margin: 40, // Reduced margin for A5
  });

  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);

  // --- Header ---
  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - 80;
  const includeHeader = options?.includeHeader !== false;

  if (includeHeader) {
    if (collegeDetails?.header_image) {
      try {
        doc.image(collegeDetails.header_image, 40, 18, {
          fit: [contentWidth, 82],
          align: "center",
        });
      } catch (_) {}
      doc
        .moveTo(40, 105)
        .lineTo(pageWidth - 40, 105)
        .strokeColor("#1E40AF")
        .lineWidth(1.5)
        .stroke();
    } else {
      // LOGO
      const logoPath = path.join(__dirname, "../../../frontend/public/logo.png");
      const logoWidth = 60;
      const logoX = pageWidth - 40 - logoWidth; // Flush with right content margin, safely above divider

      if (fs.existsSync(logoPath)) {
        doc.image(logoPath, logoX, 42, { fit: [logoWidth, 58] });
      }

      // College Name
      doc.font("Helvetica-Bold").fontSize(22).fillColor("#1E40AF"); // Royal Blue
      doc.text(
        (collegeDetails.name || "PYDAH COLLEGE OF ENGINEERING").toUpperCase(),
        40,
        30,
        { align: "center", width: contentWidth },
      );

      // Subtitle/Address
      doc.font("Helvetica").fontSize(10).fillColor("#1E40AF"); // Keeping it Blue as per photo
      doc.text(
        "(Approved by AICTE & Affiliated to JNT University, Kakinada)",
        40,
        58,
        { align: "center", width: contentWidth },
      );
      doc.text("Yanam Road, Patavala, KAKINADA-533 461, E.G.DT.", 40, 72, {
        align: "center",
        width: contentWidth,
      });

      // Phone/Website
      const contactParts = [];
      if (collegeDetails.phone) contactParts.push(`Ph: ${collegeDetails.phone}`);
      if (collegeDetails.website) contactParts.push(`Website : ${collegeDetails.website}`);
      if (contactParts.length > 0) {
        doc.text(
          contactParts.join('   '),
          40,
          86,
          { align: "center", width: contentWidth },
        );
      }

      // Line separator
      doc
        .moveTo(40, 105)
        .lineTo(pageWidth - 40, 105)
        .strokeColor("#1E40AF")
        .lineWidth(1.5)
        .stroke();
    }
  }

  // Date (right-aligned to content margin)
  const today = new Date().toLocaleDateString("en-GB"); // DD/MM/YYYY
  const dateLabel = "Date: ";
  doc.font("Helvetica-Bold").fontSize(11);
  const labelW = doc.widthOfString(dateLabel);
  doc.font("Helvetica").fontSize(11);
  const valW = doc.widthOfString(today);
  const dateStartX = Math.max(40, pageWidth - 40 - (labelW + valW));
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#1E40AF");
  doc.text(dateLabel, dateStartX, 115, { continued: true, lineBreak: false });
  doc.font("Helvetica").text(today, { underline: false, lineBreak: false });

  // --- Title ---
  doc.moveDown(2); // roughly y=140
  const titleY = 145;
  doc.font("Helvetica-Bold").fontSize(18).fillColor("#1E40AF");
  // Draw text with underline manually to control style better or use option
  const title = "STUDY CERTIFICATE";
  const titleWidth = doc.widthOfString(title);
  doc.text(title, (pageWidth - titleWidth) / 2, titleY, { underline: true });

  // --- Body ---
  // Ensure request_data is parsed
  let requestData = request.request_data;
  if (typeof requestData === "string") {
    try {
      requestData = JSON.parse(requestData);
    } catch (e) {
      requestData = {};
    }
  } else if (!requestData) {
    requestData = {};
  }

  // Data Preparation with padding for "blank line" look
  const pad = (str) => `  ${str}  `;

  // Helper to format name: First Full, Middles Initialized, Last Full.
  // User req: "first word and last word needed to be shown and the remaining words are neede to be shown with the capital letters with the ."
  // Actually commonly: "Surname F. M." or "First M. Last".
  // Interpreting strictly: "Word1" + initials + "WordN"
  const formatName = (fullName) => {
    if (!fullName) return "________________";
    const parts = fullName.trim().split(/\s+/);
    if (parts.length <= 2) return fullName;

    // First word full
    let formatted = parts[0];
    // Middle words initials
    for (let i = 1; i < parts.length - 1; i++) {
      formatted += ` ${parts[i].charAt(0).toUpperCase()}.`;
    }
    // Last word full
    formatted += ` ${parts[parts.length - 1]}`;
    return formatted;
  };

  const studentNameInput = student.student_name || "________________";
  const studentName = formatName(studentNameInput).toUpperCase();

  const parentName = (
    student.father_name ||
    student.guardian_name ||
    "________________"
  ).toUpperCase();
  // Prefer PIN number if available, fallback to admission number
  const pinNo = (student.pin_no || student.admission_number || "________________").toUpperCase();
  const year = student.current_year ? student.current_year.toString() : "__";
  const sem = student.current_semester
    ? student.current_semester.toString()
    : "__";

  // Only use data if it exists, otherwise use placeholders
  const course = student.course ? student.course.toUpperCase() : "_________";
  const branch = (student.branch || "").toUpperCase();

  // Calculate Academic Year only if student data exists, otherwise placeholder
  let academicYear = student.academic_year;
  if (!academicYear && student.admission_number) {
    // Only calc if it's a real student record
    const currentMonth = new Date().getMonth(); // 0-11
    const currentYr = new Date().getFullYear();
    if (currentMonth < 5) academicYear = `${currentYr - 1}-${currentYr}`;
    else academicYear = `${currentYr}-${currentYr + 1}`;
  } else if (!academicYear) {
    academicYear = "_________";
  }

  const purpose = requestData.purpose || "__________________________________";

  // Font Config
  const bodyFont = "Helvetica";
  const bodySize = 12.5;
  const dataFont = "Helvetica-Bold";
  const dataSize = 12.5;
  const baseColor = "#1E40AF"; // Blue
  const dataColor = "#000000"; // Black for filled data

  const startY = 190;
  const horizontalPadding = 40;
  const maxBodyWidth = pageWidth - horizontalPadding * 2;
  const footerY = doc.page.height - 80;

  // Build word-level tokens for filled values so multi-word fields wrap cleanly without losing continuous underlines
  const pushField = (target, rawValue, fallbackBlank, isFilled) => {
    if (!isFilled) {
      target.push({
        text: fallbackBlank,
        font: dataFont,
        fontSize: dataSize,
        color: dataColor,
        underline: false,
      });
      return;
    }
    const words = String(rawValue).trim().split(/\s+/).filter(Boolean);
    words.forEach((word, idx) => {
      const prefix = idx === 0 ? "\u00A0" : "";
      const suffix = idx === words.length - 1 ? "\u00A0" : "";
      target.push({
        text: `${prefix}${word}${suffix}`,
        font: dataFont,
        fontSize: dataSize,
        color: dataColor,
        underline: true,
      });
      if (idx < words.length - 1) {
        target.push({
          text: " ",
          font: dataFont,
          fontSize: dataSize,
          color: dataColor,
          underline: true,
        });
      }
    });
  };

  const bodySegments = [];
  const pushBody = (text) => {
    bodySegments.push({
      text,
      font: bodyFont,
      fontSize: bodySize,
      color: baseColor,
    });
  };

  pushBody("This is to certify that Mr./Ms. ");
  pushField(
    bodySegments,
    student.student_name ? formatName(student.student_name).toUpperCase() : "",
    "______________",
    Boolean(student.student_name)
  );
  pushBody(" (PIN No. ");
  pushField(
    bodySegments,
    (student.pin_no || student.admission_number)
      ? String(student.pin_no || student.admission_number).toUpperCase()
      : "",
    "__________",
    Boolean(student.pin_no || student.admission_number)
  );
  pushBody(") S/o, D/o of Sri ");
  pushField(
    bodySegments,
    student.father_name ? student.father_name.toUpperCase() : "",
    "______________",
    Boolean(student.father_name)
  );
  pushBody(" is studying ");
  pushField(bodySegments, year, "__", year !== "__");
  pushBody(" year ");
  pushField(bodySegments, sem, "__", sem !== "__");
  pushBody(" sem in ");
  pushField(bodySegments, course, "_________", course !== "_________");
  pushBody(" ");
  pushField(
    bodySegments,
    student.branch ? branch : "",
    "________",
    Boolean(student.branch)
  );
  pushBody(" Branch during the academic Year ");
  pushField(
    bodySegments,
    academicYear,
    academicYear,
    !academicYear.includes("_")
  );
  pushBody(" in our college. This is being issued for the purpose of getting ");
  const hasPurpose = Boolean(
    requestData.purpose &&
    requestData.purpose !== "__________________________________"
  );
  pushField(
    bodySegments,
    hasPurpose ? String(requestData.purpose).toUpperCase() : "",
    "__________________",
    hasPurpose
  );
  pushBody(" only.");

  const wrappedLines = wrapSegmentsToWidth(doc, bodySegments, maxBodyWidth);
  const lineHeight =
    wrappedLines.length <= 4
      ? 28
      : Math.min(
          26,
          Math.max(20, Math.floor((footerY - startY - 24) / Math.max(wrappedLines.length - 1, 1)))
        );

  wrappedLines.forEach((lineSegments, idx) => {
    const isLastLine = idx === wrappedLines.length - 1;
    drawJustifiedLine(
      doc,
      startY + lineHeight * idx,
      lineSegments,
      horizontalPadding,
      maxBodyWidth,
      !isLastLine
    );
  });

  // --- Footer ---
  doc.font("Helvetica-Bold").fontSize(14).fillColor("#1E40AF");
  doc.text("Seal :", horizontalPadding, footerY, { lineBreak: false });
  doc.text("PRINCIPAL", horizontalPadding, footerY, {
    width: maxBodyWidth,
    align: "right",
    lineBreak: false,
  });

  if (includeHeader && collegeDetails?.footer_image) {
    try {
      doc.image(collegeDetails.footer_image, 0, doc.page.height - 45, {
        width: pageWidth,
        height: 45,
      });
    } catch (_) {}
  }

  doc.end();

  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(filePath));
    stream.on("error", reject);
  });
};

/**
 * Generate Refund Application PDF
 */
const generateRefundApplication = async (student, request, collegeDetails, options = {}) => {
  const tempDir = os.tmpdir();
  const fileName = `refund_application_${student.admission_number}_${Date.now()}.pdf`;
  const filePath = path.join(tempDir, fileName);
  const layout =
    options?.orientation === "portrait" || options?.orientation === "landscape"
      ? options.orientation
      : "portrait";

  const doc = new PDFDocument({
    size: "A4",
    layout,
    margin: 40,
  });

  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - 80;
  const leftMargin = 40;
  const rightMargin = pageWidth - 40;
  const includeHeader = options?.includeHeader !== false;

  // --- Header ---
  if (includeHeader) {
    // Logo
    const logoPath = path.join(__dirname, "../../../frontend/public/logo.png");
    const logoWidth = 80;
    const logoHeight = 60; // Approx aspect ratio

    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, leftMargin, 40, {
        width: logoWidth,
        height: logoHeight,
        fit: [logoWidth, logoHeight],
      });
    }

    // College Name & Address
    const headerTextLeft = leftMargin + logoWidth + 20;
    const headerTextWidth = contentWidth - logoWidth - 20;

    doc.font("Helvetica-Bold").fontSize(24).fillColor("#000000");
    doc.text("Pydah Group of Institutions", headerTextLeft, 45, {
      align: "center",
      width: headerTextWidth,
    });

    // S3 Label (Top Right)
    doc.fontSize(16).text("S3", rightMargin - 40, 45);
  }

  // Gray Title Bar
  const titleBarY = 110;
  const titleBarHeight = 25;
  doc
    .rect(leftMargin, titleBarY, contentWidth, titleBarHeight)
    .fillColor("#808080")
    .fill();

  doc.font("Helvetica-Bold").fontSize(12).fillColor("#FFFFFF");
  doc.text("APPLICATION FOR REFUND OF EXCESS FEES", leftMargin, titleBarY + 7, {
    width: contentWidth,
    align: "center",
  });

  doc.fillColor("#000000");

  // --- Parse Data ---
  let requestData = request.request_data;
  if (typeof requestData === "string") {
    try {
      requestData = JSON.parse(requestData);
    } catch (e) {
      requestData = {};
    }
  } else if (!requestData) {
    requestData = {};
  }

  const today = new Date().toLocaleDateString("en-IN"); // DD/MM/YYYY

  // Student Details
  const studentName = (student.student_name || "").toUpperCase();
  const pinNo = (student.pin_no || student.admission_number || "").toUpperCase();
  const course = (student.course || "").toUpperCase();
  const branch = (student.branch || "").toUpperCase();
  const year = student.current_year ? student.current_year.toString() : "";
  const sem = student.current_semester
    ? student.current_semester.toString()
    : "";
  const yearSem = year && sem ? `${year} Year & ${sem} Sem` : "";

  // Form Details
  const reason =
    requestData.reason ||
    requestData.purpose ||
    "___________________________________________________________________";
  const excessAmount = requestData.excess_amount || "_________________";
  const amountInWords =
    requestData.amount_in_words ||
    "_________________________________________________________________";

  // --- Top Block (2 columns) ---
  const topBlockY = titleBarY + titleBarHeight + 20;
  const col1Left = leftMargin;
  const col2Left = leftMargin + contentWidth / 2;
  const colWidth = contentWidth / 2 - 10;

  const boxHeight = 100;

  // Draw Box
  doc.rect(leftMargin, topBlockY, contentWidth, boxHeight).stroke();
  doc
    .moveTo(col2Left, topBlockY)
    .lineTo(col2Left, topBlockY + boxHeight)
    .stroke();

  // Column 1 Content
  let y = topBlockY + 10;
  doc.font("Helvetica").fontSize(10);
  doc.text("To, The Administrative Officer,", col1Left + 5, y);
  y += 20;
  // College name from DB or fallback
  doc.text(
    `${collegeDetails.name || "Pydah College of Engineering"}`,
    col1Left + 5,
    y,
  );
  doc
    .moveTo(col1Left + 5, y + 12)
    .lineTo(col1Left + colWidth - 5, y + 12)
    .stroke(); // Underline

  y += 30;
  doc.text("Date of Application:", col1Left + 5, y);
  doc.text(today, col1Left + 100, y); // Pre-fill date

  // Column 2 Content
  y = topBlockY + 10;
  doc.text("From Student Name:", col2Left + 5, y);
  doc.font("Helvetica-Bold").text(studentName, col2Left + 105, y);
  doc
    .moveTo(col2Left + 105, y + 12)
    .lineTo(col2Left + colWidth - 5, y + 12)
    .stroke(); // Underline

  y += 20;
  doc.font("Helvetica").text("Pin Number:", col2Left + 5, y);
  doc.font("Helvetica-Bold").text(pinNo, col2Left + 65, y);
  doc
    .moveTo(col2Left + 65, y + 12)
    .lineTo(col2Left + colWidth - 5, y + 12)
    .stroke();

  y += 20;
  doc.font("Helvetica").text("Course & Branch:", col2Left + 5, y);
  doc.font("Helvetica-Bold").text(`${course} - ${branch}`, col2Left + 90, y);
  doc
    .moveTo(col2Left + 90, y + 12)
    .lineTo(col2Left + colWidth - 5, y + 12)
    .stroke();

  y += 20;
  doc.font("Helvetica").text("Year & Sem:", col2Left + 5, y);
  doc.font("Helvetica-Bold").text(yearSem, col2Left + 65, y);
  doc
    .moveTo(col2Left + 65, y + 12)
    .lineTo(col2Left + colWidth - 5, y + 12)
    .stroke();

  // --- Body ---
  doc.font("Helvetica").fontSize(10);
  let bodyY = topBlockY + boxHeight + 20;

  doc.text("Sir,", leftMargin, bodyY);
  bodyY += 20;

  const lineHeight = 20;

  // Line 1
  doc.text(
    "I have paid the excess fee through the following Cheques(s) / DD/ Online Transfer/Cash",
    leftMargin,
    bodyY,
  );
  bodyY += lineHeight;

  // Line 2
  /*
     We need to layout: "towards the reason: _____________ ..."
     Instead of simple continued text which can be tricky with exact widths,
     we can manually place text segments to control the "blank" line length.
  */
  const reasonLabel = "towards the reason: ";
  doc.text(reasonLabel, leftMargin, bodyY, { continued: true });

  // Use a fixed width or calculated width for the underline to avoid it being "too long"
  // If reason is empty/blank (preview), use a fixed length that fits neatly.
  const reasonText = requestData.reason || requestData.purpose || "";
  // If text exists, use it with padding. If not, use line.
  const displayReason = reasonText
    ? `  ${reasonText}  `
    : "________________________________________________________";

  doc.font("Helvetica-Bold").text(displayReason, { underline: true });
  doc.font("Helvetica"); // Reset
  bodyY += lineHeight;

  // Line 3
  const excessLabel =
    "to the college. In this regard kindly refund the excess paid amount of Rs. ";
  doc.text(excessLabel, leftMargin, bodyY, { continued: true });

  const excessText = requestData.excess_amount || "";
  const displayExcess = excessText ? `  ${excessText}  ` : "__________________";

  doc.font("Helvetica-Bold").text(displayExcess, { underline: true });
  doc.font("Helvetica"); // Reset
  bodyY += lineHeight;

  // Line 4
  const wordsLabel = "(In words) ";
  doc.text(wordsLabel, leftMargin, bodyY, { continued: true });

  const wordsText = requestData.amount_in_words || "";
  const displayWords = wordsText
    ? `  ${wordsText}  `
    : "________________________________________________________";

  doc.font("Helvetica-Bold").text(displayWords, { underline: true });
  doc.font("Helvetica"); // Reset
  bodyY += lineHeight + 10;

  // --- Table ---
  const tableTop = bodyY;
  const tableHeaders = [
    "Type of Fees",
    "Receipt No.",
    "Amount",
    "Mode of Payment",
  ];
  const tableColWidths = [
    contentWidth * 0.25,
    contentWidth * 0.25,
    contentWidth * 0.25,
    contentWidth * 0.25,
  ];

  // Header
  let x = leftMargin;
  doc.font("Helvetica-Bold").fontSize(10);
  tableHeaders.forEach((header, i) => {
    doc.rect(x, tableTop, tableColWidths[i], 20).stroke();
    doc.text(header, x + 5, tableTop + 5);
    x += tableColWidths[i];
  });

  // Rows (3 empty rows as per image)
  let rowY = tableTop + 20;
  for (let i = 0; i < 3; i++) {
    x = leftMargin;
    tableHeaders.forEach((header, j) => {
      doc.rect(x, rowY, tableColWidths[j], 20).stroke();
      x += tableColWidths[j];
    });
    rowY += 20;
  }

  bodyY = rowY + 10;

  // --- Declaration ---
  doc.font("Helvetica").fontSize(10);
  doc.text(
    "I accept to receive the excess amount in the form of cheque only. I further certify that I have neither received the refund so far nor have claimed it earlier.",
    leftMargin,
    bodyY,
    { width: contentWidth },
  );

  bodyY += 40;
  doc.text("Student Signature", rightMargin - 100, bodyY);

  // --- Office Use Box ---
  const officeBoxTop = bodyY + 40;
  const officeBoxHeight = 150;

  // Check page range
  if (officeBoxTop + officeBoxHeight > doc.page.height - 40) {
    doc.addPage();
    // Reset Y if new page... but let's assume it fits for now or let PDFKit handle flow if we weren't using absolute drawing.
    // Since we are using absolute rects, we REALLY should check.
    // But for simplicity, let's assume single page for now unless content pushes it.
  }

  // Black Header
  doc
    .rect(leftMargin, officeBoxTop, contentWidth, 20)
    .fillColor("black")
    .fill();
  doc
    .fillColor("white")
    .font("Helvetica-Bold")
    .text("OFFICE USE ONLY", leftMargin, officeBoxTop + 5, {
      width: contentWidth,
      align: "center",
    });
  doc.fillColor("black");

  // Grid
  const gridTop = officeBoxTop + 20;
  const gridHeight = officeBoxHeight - 20;
  const midX = leftMargin + contentWidth / 2;
  const midY = gridTop + gridHeight / 2;

  // Outer Box
  doc.rect(leftMargin, gridTop, contentWidth, gridHeight).stroke();
  // Vertical split
  doc
    .moveTo(midX, gridTop)
    .lineTo(midX, gridTop + gridHeight)
    .stroke();
  // Horizontal split
  doc
    .moveTo(leftMargin, midY)
    .lineTo(leftMargin + contentWidth, midY)
    .stroke();

  doc.font("Helvetica-Bold").fontSize(9);

  // Top Left
  doc.text("A.O Remark's", leftMargin + 5, gridTop + 5, { underline: true });

  // Top Right
  doc.text("Principal Remark's", midX + 5, gridTop + 5, { underline: true });

  // Bottom Left
  doc.text("Accountant Remark's:", leftMargin + 5, midY + 5, {
    underline: true,
  });
  doc.font("Helvetica").fontSize(8);
  doc.text("Refund posted in ezschool on:", leftMargin + 5, midY + 45);
  doc.text("Refund Cheque No & dated", leftMargin + 5, midY + 60);

  // Bottom Right
  doc.font("Helvetica-Bold").fontSize(9);
  doc.text("Authority Approval for release", midX + 5, midY + 5, {
    underline: true,
  });

  doc
    .fontSize(7)
    .text("Form revised on 06/07/2021", leftMargin, doc.page.height - 30);

  doc.end();

  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(filePath));
    stream.on("error", reject);
  });
};

/**
 * Generate Dynamic Certificate based on JSON Config
 */
const generateDynamicCertificate = async (
  student,
  request,
  collegeDetails,
  config,
  options = {},
) => {
  const tempDir = os.tmpdir();
  const fileName = `dynamic_cert_${Date.now()}.pdf`;
  const filePath = path.join(tempDir, fileName);
  const includeHeader = options?.includeHeader !== false;

  const doc = new PDFDocument({
    size: config.size || "A4",
    layout:
      options?.orientation === "portrait" || options?.orientation === "landscape"
        ? options.orientation
        : config.layout || "portrait",
    margin: 0, // We control positioning manually
  });

  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);

  // Prepare Data for Replacement
  let requestData = request.request_data;
  if (typeof requestData === "string") {
    try {
      requestData = JSON.parse(requestData);
    } catch (e) {
      requestData = {};
    }
  } else {
    requestData = requestData || {};
  }

  const data = {
    // Basic Fields
    student_name: (student.student_name || "").toUpperCase(),
    admission_number: (student.admission_number || student.pin_no || "").toUpperCase(),
    pin_no: (student.pin_no || student.admission_number || "").toUpperCase(),
    course: (student.course || "").toUpperCase(),
    branch: (student.branch || "").toUpperCase(),
    current_year: student.current_year ? student.current_year.toString() : "",
    current_semester: student.current_semester
      ? student.current_semester.toString()
      : "",
    dob: student.dob ? new Date(student.dob).toLocaleDateString("en-IN") : "",
    email: student.email || "",
    phone_number: student.phone_number || "",

    // College Details
    college_name: collegeDetails.name || "Pydah Group of Institutions",
    college_address: collegeDetails.address || "",
    college_phone: collegeDetails.phone || "",
    college_email: collegeDetails.email || "",

    // Dates & Sequence
    date: new Date().toLocaleDateString("en-IN"),
    current_date: new Date().toLocaleDateString("en-IN"),
    sequence_no: request?.sequence_no || student?.sequence_no || `SR-${new Date().getFullYear()}-${String(request?.id || student?.id || 1).padStart(4, "0")}`,
    sequence: (request?.sequence_no || student?.sequence_no || "").includes("-") ? (request?.sequence_no || student?.sequence_no).split("-").pop() : String(request?.id || student?.id || 1).padStart(4, "0"),
    serial_no: request?.sequence_no || student?.sequence_no || `SR-${new Date().getFullYear()}-${String(request?.id || student?.id || 1).padStart(4, "0")}`,
    ref_no: request?.sequence_no || student?.sequence_no || `SR-${new Date().getFullYear()}-${String(request?.id || student?.id || 1).padStart(4, "0")}`,
    certificate_no: request?.sequence_no || student?.sequence_no || `SR-${new Date().getFullYear()}-${String(request?.id || student?.id || 1).padStart(4, "0")}`,

    // Request Specific
    ...requestData,
    ...student, // Fallback
  };

  // Helper to resolve variables
  const replaceVariables = (text) => {
    if (!text) return "";
    const resolved = text.replace(/{{(.*?)}}/g, (match, p1) => {
      const key = p1.trim();
      const val = data[key];
      if (Buffer.isBuffer(val)) return "";
      return val !== undefined ? val : match;
    });
    return applyPresentAcademicYearToCode(resolved);
  };

  // Render Elements
  if (config.elements && Array.isArray(config.elements)) {
    for (const el of config.elements) {
      if (!includeHeader && (el.content === "logo" || el.isHeader || el.header)) {
        continue;
      }
      if (el.type === "text") {
        let fontName = el.font || "Helvetica";
        if (fontName === "Bold" || fontName === "Helvetica-Bold")
          fontName = "Helvetica-Bold"; // Normalized

        doc
          .font(fontName)
          .fontSize(el.fontSize || 12)
          .fillColor(el.color || "#000000");

        const content = replaceVariables(el.content);

        const options = {
          width: el.width,
          align: el.align || "left",
        };

        if (el.x !== undefined && el.y !== undefined) {
          doc.text(content, el.x, el.y, options);
        } else {
          doc.text(content, options);
        }
      } else if (el.type === "image") {
        try {
          if (el.content && el.content.startsWith("data:image")) {
            doc.image(el.content, el.x, el.y, {
              width: el.width,
              height: el.height,
            });
          } else if (el.content === "logo") {
            const logoPath = path.join(
              __dirname,
              "../../../frontend/public/logo.png",
            );
            if (fs.existsSync(logoPath)) {
              doc.image(logoPath, el.x, el.y, {
                width: el.width,
                height: el.height,
              });
            }
          }
        } catch (e) {
          console.error("Image Render Error:", e);
        }
      } else if (el.type === "line") {
        // Improve line handling to support both legacy x/y and explicit x1/y1
        let x1 = el.x1 !== undefined ? el.x1 : el.x;
        let y1 = el.y1 !== undefined ? el.y1 : el.y;
        let x2 = el.x2 !== undefined ? el.x2 : el.x + el.width;
        let y2 = el.y2 !== undefined ? el.y2 : el.y; // Default horizontal if no y2

        doc
          .moveTo(x1, y1)
          .lineTo(x2, y2)
          .strokeColor(el.color || "#000000")
          .lineWidth(el.lineWidth || 1)
          .stroke();
      } else if (el.type === "rect") {
        doc.rect(el.x, el.y, el.width, el.height);
        if (el.fill && el.stroke) {
          doc
            .lineWidth(el.lineWidth || 1)
            .fillAndStroke(el.fill, el.color || "#000000");
        } else if (el.fill) {
          doc.fillColor(el.fill).fill();
        } else {
          doc
            .strokeColor(el.color || "#000000")
            .lineWidth(el.lineWidth || 1)
            .stroke();
        }
      } else if (el.type === "circle") {
        // pdfkit circle takes center x, y and radius
        doc.circle(el.x + el.radius, el.y + el.radius, el.radius);
        if (el.fill && el.stroke) {
          doc
            .lineWidth(el.lineWidth || 1)
            .fillAndStroke(el.fill, el.color || "#000000");
        } else if (el.fill) {
          doc.fillColor(el.fill).fill();
        } else {
          doc
            .strokeColor(el.color || "#000000")
            .lineWidth(el.lineWidth || 1)
            .stroke();
        }
      }
    }
  }

  doc.end();

  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(filePath));
    stream.on("error", reject);
  });
};

/**
 * Generate Custodian Certificate PDF
 */
const generateCustodianCertificate = async (
  student,
  request,
  collegeDetails,
  options = {},
) => {
  const tempDir = os.tmpdir();
  const fileName = `custodian_certificate_${student.admission_number}_${Date.now()}.pdf`;
  const filePath = path.join(tempDir, fileName);
  const layout =
    options?.orientation === "portrait" || options?.orientation === "landscape"
      ? options.orientation
      : "portrait";

  const doc = new PDFDocument({
    size: "A4",
    layout,
    margin: 40,
  });

  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - 80;
  const centerX = pageWidth / 2;
  const includeHeader = options?.includeHeader !== false;

  // --- Header ---
  if (includeHeader) {
    // LOGO
    const logoPath = path.join(__dirname, "../../../frontend/public/logo.png");
    const logoWidth = 90;
    const logoX = pageWidth - 130;

    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, logoX, 40, { width: logoWidth });
    }

    // College Name
    doc.font("Helvetica-Bold").fontSize(22).fillColor("#000000"); // Black as per image
    doc.text(
      (collegeDetails.name || "PYDAH COLLEGE OF ENGINEERING").toUpperCase(),
      40,
      45,
      { align: "center", width: contentWidth },
    );

    // Subtitle/Address
    doc.font("Helvetica").fontSize(10);
    doc.text(
      "(Approved by AICTE and Affiliated to JNT University, Kakinada)",
      40,
      75,
      { align: "center", width: contentWidth },
    );
    // Need to bold specific parts of address like "PATAVALA" as per image
    // Doing simple text for now to match layout roughly
    doc.text("Yanam Road, PATAVALA, KAKINADA-533461, E.G.Dt.", 40, 90, {
      align: "center",
      width: contentWidth,
    });

    // Line separator
    doc
      .moveTo(40, 110)
      .lineTo(pageWidth - 40, 110)
      .strokeColor("#000000")
      .lineWidth(1)
      .stroke();
  }

  // Date
  // Date: 28-06-2025 (Right aligned)
  const today = new Date().toLocaleDateString("en-GB"); // DD/MM/YYYY
  doc
    .font("Helvetica")
    .fontSize(11)
    .text(`Date: ${today}`, pageWidth - 160, 140);

  // --- Title ---
  doc.moveDown(4); // spacing
  const titleY = 200;
  doc
    .font("Helvetica-Bold")
    .fontSize(14)
    .text("TO WHOM SO EVER IT MAY CONCERN", 40, titleY, {
      align: "center",
      underline: true,
    });

  // --- Body ---
  doc.moveDown(3);
  const bodyY = doc.y + 20;

  // Ensure request_data is parsed
  let requestData = request.request_data;
  if (typeof requestData === "string") {
    try {
      requestData = JSON.parse(requestData);
    } catch (e) {
      requestData = {};
    }
  } else if (!requestData) {
    requestData = {};
  }

  const studentName = (
    student.student_name || "________________"
  ).toUpperCase();
  const parentName = (
    student.father_name ||
    student.guardian_name ||
    "________________"
  ).toUpperCase();
  const rollNo = (student.pin_no || student.admission_number || "________________").toUpperCase();
  const course = student.course || "________"; // e.g. B.Tech
  const branch = student.branch || "________"; // e.g. Computer Science & Engineering

  doc.font("Helvetica").fontSize(12).lineGap(6);

  // "This is to certify that Mr. [NAME] S/o [PARENT] bearing Roll No: [ROLL] is studying [COURSE] ([BRANCH]) in our College."
  // Using continuous text with embedded bold fonts is tricky in PDFKit without multiple text calls or rich text plugins.
  // We will construct it carefully or use standard text for now, bolding is hard inline without exact positioning or a plugin.
  // We will try to simulate bolding by changing font for the whole line if acceptable, or just splitting logic.
  // Given the image, specific variables are bold.

  const textX = 60;
  const textWidth = pageWidth - 120;
  let currentY = bodyY;

  // Helper to draw varied text
  const drawText = (text, isBold = false) => {
    doc
      .font(isBold ? "Helvetica-Bold" : "Helvetica")
      .text(text, { continued: true });
  };

  doc.text("This is to certify that ", textX, currentY, {
    continued: true,
    align: "justify",
    width: textWidth,
  });
  doc
    .font("Helvetica-Bold")
    .text(`Mr./Ms. ${studentName}`, { continued: true });
  doc.font("Helvetica").text(" S/o, D/o ", { continued: true });
  doc.font("Helvetica-Bold").text(`${parentName}`, { continued: true });
  doc.font("Helvetica").text(" bearing Roll No: ", { continued: true });
  doc.font("Helvetica-Bold").text(`${rollNo}`, { continued: true });
  doc.font("Helvetica").text(" is studying ", { continued: true });
  doc.font("Helvetica-Bold").text(`${course} (${branch})`, { continued: true });
  doc.font("Helvetica").text(" in our College.", { continued: false });

  doc.moveDown(2);
  doc.text("The following Certificate is in our Custody.", { align: "center" });
  doc.moveDown(1.5);

  // List of Certificates
  // Expecting 'custody_list' in requestData, comma separated
  // e.g. "S.S.C Certificate, Diploma Certificate"
  const certsRaw =
    requestData.custody_list ||
    requestData.certificates ||
    "_______________________";
  const certList = certsRaw
    .split(",")
    .map((c) => c.trim())
    .filter((c) => c);

  let listY = doc.y;
  const listX = centerX - 60; // Approximate center alignment for list

  if (certList.length > 0) {
    certList.forEach((cert, idx) => {
      doc.font("Helvetica-Bold").text(`${idx + 1}. ${cert}`, listX, listY);
      listY += 25;
    });
  } else {
    doc.font("Helvetica-Bold").text(`1. ${certsRaw}`, listX, listY);
    listY += 25;
  }

  doc.y = listY + 20;

  // Purpose
  const purpose = requestData.purpose || "Passport Verification";
  doc.moveDown(2);
  doc
    .font("Helvetica")
    .text(
      `This Certificate is issued on his request for ${purpose}.`,
      textX,
      doc.y,
      { align: "center" },
    );

  // --- Footer ---
  const footerY = doc.page.height - 150;

  doc.font("Helvetica-Bold").text("Principal", 60, footerY);
  doc.font("Helvetica").text("(Dr.P.V.Surya Prakash)", 40, footerY + 20);

  doc.end();

  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(filePath));
    stream.on("error", reject);
  });
};

/**
 * Generate certificate from three-section template
 * @param {Object} template - Template configuration with top/middle/bottom content
 * @param {Object} processedContent - Pre-processed content with variables replaced
 * @param {Object} student - Student data
 * @param {Object} collegeDetails - College information
 * @returns {Promise<string>} - Path to generated PDF
 */
const generateTemplatedCertificate = async (
  template,
  processedContent,
  student,
  collegeDetails,
  options = {},
) => {
  const tempDir = os.tmpdir();
  const fileName = `certificate_${Date.now()}.pdf`;
  const filePath = path.join(tempDir, fileName);
  const includeHeader = options?.includeHeader !== false;

  // Determine page size
  let pageSize = "A4";
  let pageLayout = "portrait";

  if (template.page_size) pageSize = template.page_size;
  if (options?.orientation === "portrait" || options?.orientation === "landscape") {
    pageLayout = options.orientation;
  } else if (template.page_orientation) {
    pageLayout = template.page_orientation;
  }

  const doc = new PDFDocument({
    size: pageSize,
    layout: pageLayout,
    margin: 0,
  });

  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);

  // Get page dimensions
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;

  // Get padding values with validation (max 100px to prevent excessive margins)
  const paddingLeft = Math.min(
    Math.max(parseInt(template.padding_left) || 40, 20),
    100,
  );
  const paddingRight = Math.min(
    Math.max(parseInt(template.padding_right) || 40, 20),
    100,
  );
  const paddingTop = Math.min(
    Math.max(parseInt(template.padding_top) || 40, 10),
    80,
  );
  const paddingBottom = Math.min(
    Math.max(parseInt(template.padding_bottom) || 40, 10),
    80,
  );

  const contentWidth = pageWidth - paddingLeft - paddingRight;

  // Calculate header and optional footer heights with validation
  const headerHeight = Math.min(
    Math.max(parseInt(template.header_height) || 80, 50),
    150,
  );
  const hasFooterDiskFile = Boolean(
    template.footer_image_url &&
    !String(template.footer_image_url).startsWith("/api/"),
  );
  const hasFooter = Boolean(
    includeHeader && (collegeDetails?.footer_image || hasFooterDiskFile),
  );
  const footerHeight = hasFooter
    ? Math.min(Math.max(parseInt(template.footer_height) || 65, 40), 140)
    : 0;

  const renderFooterBanner = () => {
    if (!hasFooter) return;
    const footerY = pageHeight - footerHeight;
    const prevX = doc.x;
    const prevY = doc.y;
    if (collegeDetails.footer_image) {
      try {
        doc.image(collegeDetails.footer_image, 0, footerY, {
          width: pageWidth,
          height: footerHeight,
        });
      } catch (error) {
        console.error("Error rendering footer image from buffer:", error);
      }
    } else if (hasFooterDiskFile) {
      try {
        const footerPath = path.join(
          process.cwd(),
          template.footer_image_url.startsWith("/")
            ? template.footer_image_url.substring(1)
            : template.footer_image_url,
        );
        if (fs.existsSync(footerPath)) {
          doc.image(footerPath, 0, footerY, {
            width: pageWidth,
            height: footerHeight,
          });
        }
      } catch (error) {
        console.error("Error loading footer image from path:", error);
      }
    }
    doc.x = prevX;
    doc.y = prevY;
  };

  if (hasFooter) {
    renderFooterBanner();
    doc.on("pageAdded", renderFooterBanner);
  }

  // Set initial Y position (will be adjusted after header is rendered)
  let currentY = paddingTop;
  let headerRendered = false;

  if (includeHeader) {
    if (collegeDetails.header_image) {
      try {
        doc.image(collegeDetails.header_image, 0, 0, {
          width: pageWidth,
          height: headerHeight,
        });
        currentY = headerHeight + 15; // Small spacing after header
        headerRendered = true;
      } catch (error) {
        console.error("Error rendering header image from buffer:", error);
      }
    } else if (template.header_image_url) {
      try {
        const headerPath = path.join(
          process.cwd(),
          template.header_image_url.startsWith("/")
            ? template.header_image_url.substring(1)
            : template.header_image_url,
        );
        if (fs.existsSync(headerPath)) {
          doc.image(headerPath, 0, 0, { width: pageWidth, height: headerHeight });
          currentY = headerHeight + 15; // Small spacing after header
          headerRendered = true;
        }
      } catch (error) {
        console.error("Error loading header image from path:", error);
      }
    }

    // Fallback: If no header image is present, check dynamic college header from metadata
    if (!headerRendered) {
      const savedHeader = collegeDetails?.header_content || collegeDetails?.metadata?.header_content;
      if (!processedContent.topContent && savedHeader && savedHeader.trim()) {
        processedContent.topContent = savedHeader;
      } else if (!processedContent.topContent) {
        processedContent.topContent = `[center][b][size:16]${(collegeDetails?.name || 'PYDAH COLLEGE OF ENGINEERING').toUpperCase()}[/size][/b][/center]\n[center][size:10](Approved by AICTE, Affiliated to Andhra University, Accredited by NAAC 'A+' Grade)[/size][/center]\n[center][size:9]${collegeDetails?.address || 'Yanam Road, Tallarevu, Patavala, Andhra Pradesh 533461'} | Phone: ${collegeDetails?.phone || collegeDetails?.contact || '8331040530'} | Website: ${collegeDetails?.website || 'www.pydah.edu.in'}[/size][/center]\n------------------------------------------------------------------------------------------------------------------------`;
      }
      currentY = paddingTop + 10;
    }
  } else {
    // When printing ONLY CONTENT (no digital header) for pre-printed letterhead stationary:
    // Preserve header offset space so certificate body starts nicely below physical letterhead
    currentY = Math.max(headerHeight + 15, paddingTop + 20);
  }

  // Calculate maximum Y position (reserve bottom space when graphic footer banner is active)
  const maxContentY = hasFooter
    ? pageHeight - Math.max(paddingBottom, footerHeight + 10)
    : pageHeight - paddingBottom - 10;

  // Measure a single text section's content height and empty line count
  const measureSectionMetrics = (content, fSize, lGap, sigBlockH = 42, scale = 1) => {
    if (!content || content.trim() === "") return { height: 0, emptyLines: 0 };
    const rawLines = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    let emptyLines = 0;
    let height = 0;
    let inTableCount = false;

    rawLines.forEach((l) => {
      const tr = l.trim();
      if (/^\[table\]/i.test(tr)) { inTableCount = true; return; }
      if (/^\[\/table\]/i.test(tr)) { inTableCount = false; height += 10; return; }
      if (inTableCount) {
        if (/^\[tr\]/i.test(tr)) height += Math.max(fSize * 1.8, 22);
        return;
      }
      if (!tr) {
        emptyLines++;
        return;
      }
      if (/__PRINCIPAL_SIGNATURE__/i.test(tr)) {
        height += sigBlockH;
        return;
      }
      if (/^[-=*]{3,}$/.test(tr)) {
        height += 14;
        return;
      }
      let sz = fSize;
      const sm = l.match(/\[size:(\d+)\]/i);
      if (sm) sz = Math.min(Math.max(parseInt(sm[1], 10) * scale, 7), 28);
      const isB = /\[(b|bold)\]/i.test(l);
      const fn = isB ? "Helvetica-Bold" : "Helvetica";
      const clean = l.replace(/\[\/?(?:b|bold|i|italic|u|underline|s|strike|sub|sup|size:\d+|color:[^\]]+|font:[^\]]+|highlight:[^\]]+|center|left|right|justify)\]/gi, "");
      height += doc.font(fn).fontSize(sz).heightOfString(clean, {
        width: contentWidth,
        align: "left",
        lineGap: lGap,
      }) + lGap + 2;
    });

    return { height, emptyLines };
  };

  // Validate spacing values and auto-fit all active sections onto a single page
  const baseFontSize = Math.min(
    Math.max(parseInt(template.font_size) || 12, 8),
    24,
  );
  const spacingMultiplier = parseFloat(template.line_spacing) || 1.6;
  let effectiveFontSize = baseFontSize;
  let effectiveLineGap = Math.max((spacingMultiplier - 1.0) * baseFontSize * 0.8, 2);
  let effectiveEmptyLineHeight = Math.max(Math.round(baseFontSize * spacingMultiplier * 0.8), 12);
  let effectiveSigHeight = 36;
  let effectiveSizeScale = 1;

  let topSpacing = Math.min(Math.max(parseInt(template.top_spacing) || 15, 5), 50);
  let middleSpacing = Math.min(Math.max(parseInt(template.middle_spacing) || 15, 5), 50);
  let bottomSpacing = Math.min(Math.max(parseInt(template.bottom_spacing) || 15, 5), 50);

  const activeSections = [];
  if (includeHeader && !headerRendered && processedContent.topContent) {
    activeSections.push({ content: processedContent.topContent, spacing: topSpacing, key: "top" });
  }
  if (processedContent.middleContent) {
    activeSections.push({ content: processedContent.middleContent, spacing: middleSpacing, key: "middle" });
  }
  if (processedContent.bottomContent) {
    activeSections.push({ content: processedContent.bottomContent, spacing: bottomSpacing, key: "bottom" });
  }

  const totalBudget = Math.max((maxContentY - currentY) * 0.92, 90);
  const computeTotalNeeded = (fSize, lGap, emptyH, sigH, scale, spacings) => {
    let sum = 0;
    let totalEmpty = 0;
    activeSections.forEach((sec, idx) => {
      const m = measureSectionMetrics(sec.content, fSize, lGap, sigH + 6, scale);
      sum += m.height;
      totalEmpty += m.emptyLines;
      if (idx < activeSections.length - 1) {
        sum += spacings[sec.key];
      }
    });
    return { needed: sum + totalEmpty * emptyH, contentOnly: sum, totalEmpty };
  };

  let spacingsMap = { top: topSpacing, middle: middleSpacing, bottom: bottomSpacing };
  let stats = computeTotalNeeded(effectiveFontSize, effectiveLineGap, effectiveEmptyLineHeight, effectiveSigHeight, effectiveSizeScale, spacingsMap);

  // 1. Compress blank lines first if content overflows single page
  if (stats.needed > totalBudget && stats.totalEmpty > 0) {
    const excess = stats.needed - totalBudget;
    const reduceBy = Math.min(Math.ceil(excess / stats.totalEmpty), effectiveEmptyLineHeight - 2);
    effectiveEmptyLineHeight = Math.max(effectiveEmptyLineHeight - reduceBy, 2);
    stats = computeTotalNeeded(effectiveFontSize, effectiveLineGap, effectiveEmptyLineHeight, effectiveSigHeight, effectiveSizeScale, spacingsMap);
  }

  // 2. Compress line gap and inter-section spacing if still overflowing
  if (stats.needed > totalBudget) {
    effectiveLineGap = 0.5;
    topSpacing = Math.min(topSpacing, 4);
    middleSpacing = Math.min(middleSpacing, 4);
    bottomSpacing = Math.min(bottomSpacing, 4);
    spacingsMap = { top: topSpacing, middle: middleSpacing, bottom: bottomSpacing };
    stats = computeTotalNeeded(effectiveFontSize, effectiveLineGap, effectiveEmptyLineHeight, effectiveSigHeight, effectiveSizeScale, spacingsMap);
  }

  // 3. Gently scale font and signature height if still taller than single-page budget (e.g. A5 landscape)
  if (stats.needed > totalBudget && stats.needed > 0) {
    const fitScale = Math.max(0.62, (totalBudget / stats.needed) * 0.92);
    effectiveSizeScale = fitScale;
    effectiveFontSize = Math.max(7.5, baseFontSize * fitScale);
    effectiveLineGap = Math.max(0.5, effectiveLineGap * fitScale);
    effectiveEmptyLineHeight = Math.max(2, effectiveEmptyLineHeight * fitScale);
    effectiveSigHeight = Math.max(20, Math.round(36 * fitScale));
  } else if (stats.needed < totalBudget * 0.85) {
    // 4. When there is plenty of vertical space on the page, spread out empty lines and line gaps evenly
    if (stats.totalEmpty > 0) {
      const targetFill = totalBudget * 0.88;
      const extraPerEmpty = (targetFill - stats.needed) / stats.totalEmpty;
      effectiveEmptyLineHeight = Math.min(28, effectiveEmptyLineHeight + Math.max(0, extraPerEmpty));
      stats = computeTotalNeeded(effectiveFontSize, effectiveLineGap, effectiveEmptyLineHeight, effectiveSigHeight, effectiveSizeScale, spacingsMap);
    }
    if (stats.needed < totalBudget * 0.85) {
      effectiveLineGap = Math.min(Math.max(effectiveLineGap, 6), baseFontSize * 0.75);
      stats = computeTotalNeeded(effectiveFontSize, effectiveLineGap, effectiveEmptyLineHeight, effectiveSigHeight, effectiveSizeScale, spacingsMap);
      if (stats.needed > totalBudget && stats.totalEmpty > 0) {
        const trim = (stats.needed - totalBudget) / stats.totalEmpty;
        effectiveEmptyLineHeight = Math.max(2, effectiveEmptyLineHeight - trim);
      }
    }
  }

  // Helper function to render text section with justify alignment and dynamic formatting
  const renderSection = (content, yPosition, additionalSpacing = 15, overrides = {}) => {
    if (!content || content.trim() === "") return yPosition;

    const rawLines = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    let y = yPosition;

    const fontSize = overrides.fontSize ?? effectiveFontSize;
    const lineGap = overrides.lineGap ?? effectiveLineGap;
    const emptyLineHeight = overrides.emptyLineHeight ?? effectiveEmptyLineHeight;
    const allowPageBreak = overrides.allowPageBreak !== false;

    let inTable = false;
    let tableRows = [];

    rawLines.forEach((line) => {
      // 0. Table Handling: [table]...[/table]
      const trimmedLine = line.trim();
      if (/^\[table\]/i.test(trimmedLine)) {
        inTable = true;
        tableRows = [];
        return;
      }
      if (/^\[\/table\]/i.test(trimmedLine)) {
        inTable = false;
        if (tableRows.length > 0) {
          const numCols = Math.max(...tableRows.map((r) => r.cells.length), 1);
          const colWidth = contentWidth / numCols;
          const rowHeight = Math.max(fontSize * 1.8, 22);

          tableRows.forEach((r) => {
            if (y + rowHeight > maxContentY) {
              doc.addPage({ size: [pageWidth, pageHeight], margins: { top: paddingTop, bottom: paddingBottom, left: paddingLeft, right: paddingRight } });
              y = paddingTop + 10;
            }
            let x = paddingLeft;
            r.cells.forEach((cellText) => {
              if (r.isHeader) {
                doc.save()
                  .rect(x, y, colWidth, rowHeight)
                  .fillAndStroke("#f1f5f9", "#94a3b8")
                  .restore();
                doc.fillColor("#0f172a")
                  .font("Helvetica-Bold")
                  .fontSize(fontSize - 1)
                  .text(cellText, x + 5, y + 5, { width: colWidth - 10, align: "left" });
              } else {
                doc.save()
                  .rect(x, y, colWidth, rowHeight)
                  .strokeColor("#cbd5e1")
                  .stroke()
                  .restore();
                doc.fillColor("#1e293b")
                  .font("Helvetica")
                  .fontSize(fontSize - 1)
                  .text(cellText, x + 5, y + 5, { width: colWidth - 10, align: "left" });
              }
              x += colWidth;
            });
            y += rowHeight;
          });
          y += 10;
        }
        return;
      }
      if (inTable) {
        if (/^\[tr\]/i.test(trimmedLine)) {
          const cells = [];
          let isHeader = false;
          const thMatches = trimmedLine.match(/\[th\]([\s\S]*?)\[\/th\]/gi) || [];
          const tdMatches = trimmedLine.match(/\[td\]([\s\S]*?)\[\/td\]/gi) || [];
          if (thMatches.length > 0) {
            isHeader = true;
            thMatches.forEach((m) => cells.push(m.replace(/\[\/?th\]/gi, "").trim()));
          } else {
            tdMatches.forEach((m) => cells.push(m.replace(/\[\/?td\]/gi, "").trim()));
          }
          tableRows.push({ isHeader, cells });
        }
        return;
      }

      // 1. Sanitize tabs, unprintable binary/control chars, and decode HTML entities (e.g. &nbsp;, &amp;)
      const sanitized = line
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFD]/g, "")
        .replace(/[\t\r]/g, " ");

      if (sanitized.trim() === "") {
        y += emptyLineHeight; // Spacing for empty lines matching editor canvas
        return;
      }

      // 3. Alignment fallback: default to "left" for standard certificate body flow
      const defaultAlign =
        template.middle_alignment &&
        ["left", "center", "right", "justify"].includes(template.middle_alignment.toLowerCase())
          ? template.middle_alignment.toLowerCase()
          : "left";

      // 4. Robust Alignment Match: respect leading alignment tag first, then Date / inline tags
      let lineAlignment = defaultAlign;
      let cleanLine = sanitized;

      // Extract plain text without BBCode tags for accurate alignment and date detection
      const plainText = cleanLine
        .replace(/\[\/?(?:b|bold|size(?::\d+)?|color(?::[^\]]+)?|font(?::[^\]]+)?|highlight(?::[^\]]+)?|u|underline|i|italic|s|strike|sub|sup)\]/gi, "")
        .trim();

      const leadingAlignMatch = cleanLine.match(/^\s*\[(left|center|right|justify)\]/i);
      if (leadingAlignMatch) {
        lineAlignment = leadingAlignMatch[1].toLowerCase();
      } else if (
        /\[right\]/i.test(cleanLine) ||
        /^(?:Date\s*:?\s*)?(?:\d{1,2}[\.\/\-]\d{1,2}[\.\/\-]\d{2,4}|@(?:current_date|date))\s*$/i.test(plainText) ||
        /^Date\s*:\s*.*$/i.test(plainText) ||
        /@date\b/i.test(plainText)
      ) {
        lineAlignment = "right";
      } else if (/\[center\]/i.test(cleanLine)) {
        lineAlignment = "center";
      } else if (/\[justify\]/i.test(cleanLine)) {
        lineAlignment = "justify";
      } else if (/\[left\]/i.test(cleanLine)) {
        lineAlignment = "left";
      }
      cleanLine = cleanLine.replace(/\[\/?(?:left|center|right|justify)\]/gi, "");

      // 5. Clean cleanLine: decode entities and trim edges appropriately based on alignment
      cleanLine = cleanLine
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/[\t\r]/g, " ");
      if (lineAlignment === "right" || lineAlignment === "center") {
        cleanLine = cleanLine.trim();
      } else {
        cleanLine = cleanLine.trimEnd(); // Keep leading spaces for paragraph indentation
      }

      if (!cleanLine || cleanLine.trim() === "") {
        y += emptyLineHeight;
        return;
      }

      // 5.5 Support horizontal divider rules (---, ===)
      if (/^[-=*]{3,}$/.test(cleanLine.trim())) {
        doc.save()
          .strokeColor("#1e3a8a")
          .lineWidth(1.2)
          .moveTo(paddingLeft, y + 4)
          .lineTo(paddingLeft + contentWidth, y + 4)
          .stroke();
        doc.strokeColor("#0f172a")
          .lineWidth(0.5)
          .moveTo(paddingLeft, y + 7)
          .lineTo(paddingLeft + contentWidth, y + 7)
          .stroke()
          .restore();
        y += 14;
        return;
      }

      if (!cleanLine || cleanLine.trim() === "") {
        y += emptyLineHeight;
        return;
      }

      // 5.55 Render Principal Signature image cleanly instead of raw binary text
      if (/__PRINCIPAL_SIGNATURE__/i.test(cleanLine)) {
        const sigWidth = Math.round(105 * effectiveSizeScale);
        const sigHeight = effectiveSigHeight;
        const textWithoutSig = cleanLine
          .replace(/__PRINCIPAL_SIGNATURE__/gi, "")
          .replace(/\[\/?(?:b|bold|size(?::\d+)?|color(?::[^\]]+)?|font(?::[^\]]+)?)\]/gi, "")
          .trim();

        if (allowPageBreak && y + sigHeight + 4 > maxContentY) {
          doc.addPage({
            size: [pageWidth, pageHeight],
            margins: { top: paddingTop, bottom: paddingBottom, left: paddingLeft, right: paddingRight },
          });
          y = paddingTop + 10;
        }

        let sigX = paddingLeft;
        if (lineAlignment === "right") {
          sigX = paddingLeft + contentWidth - sigWidth;
        } else if (lineAlignment === "center") {
          sigX = paddingLeft + (contentWidth - sigWidth) / 2;
        }

        let drewImage = false;
        if (collegeDetails?.principal_signature && Buffer.isBuffer(collegeDetails.principal_signature)) {
          try {
            doc.image(collegeDetails.principal_signature, sigX, y, { fit: [sigWidth, sigHeight] });
            drewImage = true;
          } catch (sigErr) {
            console.error("Error rendering principal signature image:", sigErr);
          }
        }

        if (!drewImage) {
          doc.save()
            .strokeColor("#0f172a")
            .lineWidth(0.8)
            .moveTo(sigX, y + sigHeight - 4)
            .lineTo(sigX + sigWidth, y + sigHeight - 4)
            .stroke()
            .restore();
        }
        y += sigHeight + 4;

        if (textWithoutSig) {
          const remH = doc.font(fontSize ? "Helvetica" : "Helvetica").fontSize(fontSize).heightOfString(textWithoutSig, {
            width: contentWidth,
            align: lineAlignment,
            lineGap: lineGap,
          });
          doc.font("Helvetica").fontSize(fontSize).fillColor("#000000").text(textWithoutSig, paddingLeft, y, {
            width: contentWidth,
            align: lineAlignment,
            lineGap: lineGap,
          });
          y += remH;
        }
        return;
      }

      // 5.6 Parse inline rich-text BBCode ([b], [i], [u], [s], [size:X], [color:...], [font:...]) into styled segments
      const resolvePdfFontName = (family, bold, italic) => {
        const f = String(family || "").toLowerCase();
        if (f.includes("times")) {
          if (bold && italic) return "Times-BoldItalic";
          if (bold) return "Times-Bold";
          if (italic) return "Times-Italic";
          return "Times-Roman";
        }
        if (f.includes("courier")) {
          if (bold && italic) return "Courier-BoldOblique";
          if (bold) return "Courier-Bold";
          if (italic) return "Courier-Oblique";
          return "Courier";
        }
        if (bold && italic) return "Helvetica-BoldOblique";
        if (bold) return "Helvetica-Bold";
        if (italic) return "Helvetica-Oblique";
        return "Helvetica";
      };

      const sanitizePdfColor = (col) => {
        const c = String(col || "").trim();
        if (!c || /var\(|transparent|inherit|initial/i.test(c)) return "#000000";
        return c;
      };

      const parseInlineSegments = (input) => {
        const tagRegex = /\[(\/?)(b|bold|i|italic|u|underline|s|strike|size(?::\d+(?:\.\d+)?)?|color(?::[^\]]+)?|font(?::[^\]]+)?)\]/gi;
        const baseFont = template.font_family || "Helvetica";
        const stateStack = [{
          bold: false,
          italic: false,
          underline: false,
          strike: false,
          size: fontSize,
          color: "#000000",
          fontFamily: baseFont,
        }];
        const segments = [];
        let lastIdx = 0;
        let match;

        while ((match = tagRegex.exec(input)) !== null) {
          if (match.index > lastIdx) {
            const textChunk = input.slice(lastIdx, match.index);
            if (textChunk) {
              segments.push({ text: textChunk, ...stateStack[stateStack.length - 1] });
            }
          }
          const isClose = match[1] === "/";
          const tagBody = match[2];
          const tagLower = tagBody.toLowerCase();

          if (isClose) {
            if (stateStack.length > 1) stateStack.pop();
          } else {
            const nextState = { ...stateStack[stateStack.length - 1] };
            if (tagLower === "b" || tagLower === "bold") nextState.bold = true;
            else if (tagLower === "i" || tagLower === "italic") nextState.italic = true;
            else if (tagLower === "u" || tagLower === "underline") nextState.underline = true;
            else if (tagLower === "s" || tagLower === "strike") nextState.strike = true;
            else if (tagLower.startsWith("size:")) {
              const parsed = Math.round(parseFloat(tagBody.slice(5)) * effectiveSizeScale);
              if (!isNaN(parsed)) nextState.size = Math.min(Math.max(parsed, 7), 36);
            } else if (tagLower.startsWith("color:")) {
              nextState.color = sanitizePdfColor(tagBody.slice(6));
            } else if (tagLower.startsWith("font:")) {
              nextState.fontFamily = tagBody.slice(5);
            }
            stateStack.push(nextState);
          }
          lastIdx = tagRegex.lastIndex;
        }

        if (lastIdx < input.length) {
          const tail = input.slice(lastIdx);
          if (tail) segments.push({ text: tail, ...stateStack[stateStack.length - 1] });
        }

        // Strip any stray unsupported formatting tokens left over inside segment text
        return segments
          .map((seg) => ({
            ...seg,
            text: seg.text.replace(/\[\/?(?:highlight(?::[^\]]+)?|sub|sup)\]/gi, ""),
          }))
          .filter((seg) => seg.text.length > 0);
      };

      // Normalize blanks for right/center alignments so PDFKit never overlaps continued segments on the right edge
      const normalizeForMeasureAndRender = (text, align) => {
        if ((align === "right" || align === "center") && /_{2,}/.test(text)) {
          return text.replace(/_{2,}/g, (m) => "\u00A0".repeat(Math.min(m.length * 2, 48)));
        }
        return text;
      };

      // Render rich-text segments (supporting underline, bold, italic, strike, inline sizes, colors, and invisible blanks)
      const renderFormattedText = (rawTaggedLine, posX, posY, textWidth, textAlign) => {
        const rawSegments = parseInlineSegments(rawTaggedLine);
        const flatParts = [];
        rawSegments.forEach((seg) => {
          const normalized = normalizeForMeasureAndRender(seg.text, textAlign);
          if (/_{2,}/.test(normalized)) {
            normalized.split(/(_{2,})/g).filter(Boolean).forEach((part) => {
              const isBlank = /^_{2,}$/.test(part);
              flatParts.push({
                ...seg,
                text: part,
                isBlank,
                underline: isBlank ? false : seg.underline,
                strike: isBlank ? false : seg.strike,
                color: isBlank ? "#ffffff" : seg.color,
              });
            });
          } else {
            flatParts.push({ ...seg, text: normalized, isBlank: false });
          }
        });

        if (flatParts.length === 0) return;

        for (let i = 0; i < flatParts.length; i++) {
          const part = flatParts[i];
          const isLast = i === flatParts.length - 1;
          const pdfFont = resolvePdfFontName(part.fontFamily, part.bold, part.italic);

          doc
            .font(pdfFont)
            .fontSize(part.size)
            .fillColor(part.color);

          const textOpts = {
            lineGap: lineGap,
            underline: part.underline,
            strike: part.strike,
            continued: !isLast,
          };

          if (i === 0) {
            doc.text(part.text, posX, posY, {
              ...textOpts,
              width: textWidth,
              align: textAlign,
            });
          } else {
            doc.text(part.text, textOpts);
          }
        }
      };

      // 5.8 Dual-alignment support: text on left, date on right on the same line
      const dualMatch = plainText.match(
        /^(.*?)(?:[\s\t]+)(Date\s*:?\s*.*|\d{1,2}[\.\/\-]\d{1,2}[\.\/\-]\d{2,4}|@(?:current_date|date))$/i,
      );
      if (
        dualMatch &&
        dualMatch[1].trim() &&
        !/^Date\s*:?$/i.test(dualMatch[1].trim()) &&
        dualMatch[2].trim()
      ) {
        const leftPart = dualMatch[1].trim();
        const rightPart = dualMatch[2].trim();
        const segs = parseInlineSegments(cleanLine);
        const maxSz = segs.reduce((m, s) => Math.max(m, s.size), fontSize);
        const anyBold = segs.some((s) => s.bold);
        const measureFont = resolvePdfFontName(template.font_family, anyBold, false);
        const lh = Math.max(
          doc.font(measureFont).fontSize(maxSz).heightOfString(leftPart, { width: contentWidth / 2 }),
          doc.font(measureFont).fontSize(maxSz).heightOfString(rightPart, { width: contentWidth / 2 }),
        );
        if (allowPageBreak && y + lh > maxContentY) {
          doc.addPage({
            size: [pageWidth, pageHeight],
            margins: { top: paddingTop, bottom: paddingBottom, left: paddingLeft, right: paddingRight },
          });
          y = paddingTop + 10;
        }
        renderFormattedText(leftPart, paddingLeft, y, contentWidth, "left");
        renderFormattedText(rightPart, paddingLeft, y, contentWidth, "right");
        y += lh;
        return;
      }

      // 6. Measure line height using max inline size & stripped plain text
      const lineSegs = parseInlineSegments(cleanLine);
      const maxLineFontSize = lineSegs.reduce((m, s) => Math.max(m, s.size), fontSize);
      const anyLineBold = lineSegs.some((s) => s.bold);
      const anyLineItalic = lineSegs.some((s) => s.italic);
      const measureFont = resolvePdfFontName(template.font_family, anyLineBold, anyLineItalic);
      const plainForMeasure = normalizeForMeasureAndRender(
        lineSegs.map((s) => s.text).join("") || plainText,
        lineAlignment,
      );
      const lineHeight =
        doc.font(measureFont).fontSize(maxLineFontSize).heightOfString(plainForMeasure, {
          width: contentWidth,
          align: lineAlignment,
          lineGap: lineGap,
        });

      if (allowPageBreak && y + lineHeight > maxContentY) {
        doc.addPage({ size: [pageWidth, pageHeight], margins: { top: paddingTop, bottom: paddingBottom, left: paddingLeft, right: paddingRight } });
        y = paddingTop + 10;
      }

      // 7. Render clean, perfectly aligned rich text
      const drawY = allowPageBreak ? y : Math.min(y, Math.max(paddingTop, maxContentY - lineHeight));
      renderFormattedText(cleanLine, paddingLeft, drawY, contentWidth, lineAlignment);

      y = drawY + lineHeight;
    });

    return y + additionalSpacing;
  };

  // Render top section (only if header is enabled and no graphic header image was already rendered)
  if (includeHeader && !headerRendered && processedContent.topContent) {
    currentY = renderSection(processedContent.topContent, currentY, topSpacing);
  }

  // Separate trailing Principal/signature sign-off into bottom block if bottomContent is empty
  let effectiveMiddle = processedContent.middleContent || "";
  let effectiveBottom = processedContent.bottomContent || "";

  if (!effectiveBottom.trim() && effectiveMiddle.trim()) {
    const midLines = effectiveMiddle.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    let sigIdx = -1;
    for (let i = midLines.length - 1; i >= Math.max(0, midLines.length - 6); i--) {
      const stripped = midLines[i]
        .replace(/\[\/?[^\]]+\]/gi, "")
        .trim();
      if (!stripped) continue;
      if (/__PRINCIPAL_SIGNATURE__/i.test(midLines[i]) || /^principal\b/i.test(stripped)) {
        sigIdx = i;
      } else {
        break;
      }
    }
    if (sigIdx > 0) {
      effectiveBottom = midLines.slice(sigIdx).join("\n").trim();
      effectiveMiddle = midLines.slice(0, sigIdx).join("\n").replace(/\s+$/, "");
    }
  }

  // Compute anchored bottom Y for Principal / signature block (just above footer)
  effectiveBottom = effectiveBottom.trim();
  let bottomStartY = maxContentY;
  if (effectiveBottom) {
    const bm = measureSectionMetrics(
      effectiveBottom,
      effectiveFontSize,
      effectiveLineGap,
      effectiveSigHeight + 6,
      effectiveSizeScale,
    );
    const bottomTotalH = bm.height + bm.emptyLines * effectiveEmptyLineHeight;
    if (currentY + bottomTotalH + 24 < maxContentY) {
      bottomStartY = maxContentY - bottomTotalH - 12;
    }
  }

  // Keep leading Title + Date block at its top position, and vertically center the body matter in the middle
  if (effectiveMiddle.trim()) {
    const mLines = effectiveMiddle.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    let dateLineIdx = -1;
    let nonEmptySeen = 0;
    for (let i = 0; i < mLines.length && nonEmptySeen < 5; i++) {
      const plain = mLines[i].replace(/\[\/?[^\]]+\]/gi, "").trim();
      if (!plain) continue;
      nonEmptySeen++;
      if (
        /^(?:Date\s*:?\s*)?\d{1,2}[\.\/\-]\d{1,2}[\.\/\-]\d{2,4}\s*$/i.test(plain) ||
        /^Date\s*:/i.test(plain)
      ) {
        dateLineIdx = i;
        break;
      }
    }

    if (dateLineIdx >= 0 && dateLineIdx < mLines.length - 1) {
      const leadText = mLines.slice(0, dateLineIdx + 1).join("\n").trim();
      const matterText = mLines.slice(dateLineIdx + 1).join("\n").trim();

      const dateEndY = renderSection(leadText, currentY, 6);
      if (matterText) {
        const middleAvail = bottomStartY - dateEndY;
        let matterFontSize = effectiveFontSize;
        let matterLineGap = effectiveLineGap;
        let matterEmptyH = effectiveEmptyLineHeight;

        let mm = measureSectionMetrics(
          matterText,
          matterFontSize,
          matterLineGap,
          effectiveSigHeight + 6,
          effectiveSizeScale,
        );
        let matterTotalH = mm.height + mm.emptyLines * matterEmptyH;

        // Elaborate font size and vertical spacing when there is generous room in the middle zone
        if (middleAvail > matterTotalH + 20) {
          const maxGap = Math.min(20, effectiveFontSize * 1.5);
          const maxFont = Math.min(18, effectiveFontSize + 5);
          for (let step = 0; step < 14; step++) {
            const nextGap = Math.min(maxGap, matterLineGap + 1);
            const nextFont = matterFontSize < maxFont ? Math.min(maxFont, matterFontSize + 0.5) : matterFontSize;
            const testM = measureSectionMetrics(matterText, nextFont, nextGap, effectiveSigHeight + 6, effectiveSizeScale);
            const testH = testM.height + testM.emptyLines * matterEmptyH;
            if (testH <= middleAvail * 0.84 && testH <= middleAvail - 18) {
              matterFontSize = nextFont;
              matterLineGap = nextGap;
              matterTotalH = testH;
              if (matterLineGap >= maxGap && matterFontSize >= maxFont) break;
            } else {
              break;
            }
          }
        }

        const centeredY =
          middleAvail > matterTotalH + 16
            ? dateEndY + Math.floor((middleAvail - matterTotalH) * 0.58)
            : dateEndY + 6;
        currentY = renderSection(matterText, centeredY, 0, {
          fontSize: matterFontSize,
          lineGap: matterLineGap,
          emptyLineHeight: matterEmptyH,
        });
      } else {
        currentY = dateEndY;
      }
    } else {
      const mm = measureSectionMetrics(
        effectiveMiddle,
        effectiveFontSize,
        effectiveLineGap,
        effectiveSigHeight + 6,
        effectiveSizeScale,
      );
      const matterTotalH = mm.height + mm.emptyLines * effectiveEmptyLineHeight;
      const middleAvail = bottomStartY - currentY;
      const centeredY =
        middleAvail > matterTotalH + 16
          ? currentY + Math.floor((middleAvail - matterTotalH) / 2)
          : currentY;
      currentY = renderSection(effectiveMiddle, centeredY, 0);
    }
  }

  // Render bottom section anchored at bottom (above footer) without creating a blank trailing page
  if (effectiveBottom) {
    const drawBottomY = Math.min(Math.max(currentY + 6, bottomStartY), maxContentY - 16);
    renderSection(effectiveBottom, drawBottomY, 0, { allowPageBreak: false });
  }

  doc.end();

  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(filePath));
    stream.on("error", reject);
  });
};

module.exports = {
  generateStudyCertificate,
  generateRefundApplication,
  generateCustodianCertificate,
  generateDynamicCertificate,
  generateTemplatedCertificate,
};
