import express from 'express';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const QR_SIGNING_SECRET =
  process.env.QR_SIGNING_SECRET && process.env.QR_SIGNING_SECRET.trim().length >= 16
    ? process.env.QR_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');

const QR_TTL_MS = 10_000; // 10 seconds rotating QR window (Method A)
const STUDENT_PASS_TTL_MS = 180_000; // 3 minutes short-lived opaque credential (Method B)

interface QrPayload {
  jti: string;
  institutionId: string;
  eventId: string;
  sessionId: string;
  issuedAt: number;
  expiresAt: number;
  gpsLat: number;
  gpsLng: number;
  allowedRadiusMeters: number;
  requireGps: boolean;
}

interface StudentPassOpaquePayload {
  jti: string;
  subRef: string;
  institutionId: string;
  issuedAt: number;
  expiresAt: number;
}

interface StudentPassServerEntry {
  studentUid: string;
  institutionId: string;
  studentName: string;
  studentId: string;
  expiresAt: number;
}

const issuedTokenStore = new Map<string, number>(); // jti -> expiresAt
const usedTokenPerStudent = new Map<string, number>(); // `${jti}:${studentUid}` -> ts
const studentSessionVerified = new Map<string, number>(); // `${sessionId}:${studentUid}` -> ts
const studentPassStore = new Map<string, StudentPassServerEntry>(); // jti -> server identity record

function pruneMemoryStores() {
  const now = Date.now();
  if (issuedTokenStore.size > 5000) {
    for (const [jti, exp] of issuedTokenStore.entries()) {
      if (now > exp + 60_000) issuedTokenStore.delete(jti);
    }
  }
  if (usedTokenPerStudent.size > 10000) {
    const cutoff = now - 6 * 60 * 60 * 1000;
    for (const [k, ts] of usedTokenPerStudent.entries()) {
      if (ts < cutoff) usedTokenPerStudent.delete(k);
    }
  }
  if (studentSessionVerified.size > 10000) {
    const cutoff = now - 24 * 60 * 60 * 1000;
    for (const [key, ts] of studentSessionVerified.entries()) {
      if (ts < cutoff) studentSessionVerified.delete(key);
    }
  }
  if (studentPassStore.size > 5000) {
    for (const [jti, entry] of studentPassStore.entries()) {
      if (now > entry.expiresAt + 60_000) studentPassStore.delete(jti);
    }
  }
}

function signPayload(canonical: string): string {
  return crypto.createHmac('sha256', QR_SIGNING_SECRET).update(canonical).digest('hex');
}

function timingSafeMatch(provided: string, expected: string): boolean {
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  return providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf);
}

function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function isNonEmptyId(val: unknown): val is string {
  return typeof val === 'string' && val.length >= 1 && val.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(val);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, serverTimeMs: Date.now(), qrTtlSeconds: Math.round(QR_TTL_MS / 1000) });
  });

  // ------------------------------------------------------------------
  // METHOD A: Club Displays Rotating QR (10-second expiry + nonce)
  // ------------------------------------------------------------------
  app.post('/api/qr/generate', (req, res) => {
    const { institutionId, eventId, sessionId, gpsLat, gpsLng, allowedRadiusMeters, requireGps } = req.body ?? {};
    if (!isNonEmptyId(eventId) || !isNonEmptyId(sessionId)) {
      return res.status(400).json({ error: 'Valid eventId and sessionId are required.' });
    }
    const instId = isNonEmptyId(institutionId) ? institutionId : 'default_inst';
    const lat = typeof gpsLat === 'number' && Number.isFinite(gpsLat) ? gpsLat : 0;
    const lng = typeof gpsLng === 'number' && Number.isFinite(gpsLng) ? gpsLng : 0;
    const radius =
      typeof allowedRadiusMeters === 'number' && Number.isFinite(allowedRadiusMeters) && allowedRadiusMeters >= 10
        ? Math.min(allowedRadiusMeters, 10000)
        : 150;

    pruneMemoryStores();
    const now = Date.now();
    const payload: QrPayload = {
      jti: crypto.randomUUID().replace(/-/g, ''),
      institutionId: instId,
      eventId,
      sessionId,
      issuedAt: now,
      expiresAt: now + QR_TTL_MS,
      gpsLat: lat,
      gpsLng: lng,
      allowedRadiusMeters: radius,
      requireGps: Boolean(requireGps) && (lat !== 0 || lng !== 0),
    };

    const encodedData = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const signature = signPayload(encodedData);
    const token = `CEMSQR.${encodedData}.${signature}`;
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex').slice(0, 32);

    issuedTokenStore.set(payload.jti, payload.expiresAt);

    return res.json({
      token,
      tokenHash,
      jti: payload.jti,
      issuedAt: payload.issuedAt,
      expiresAt: payload.expiresAt,
      ttlSeconds: Math.round(QR_TTL_MS / 1000),
    });
  });

  app.post('/api/qr/verify', (req, res) => {
    const { token, institutionId, eventId, sessionId, studentUid, studentLat, studentLng } = req.body ?? {};

    if (typeof token !== 'string' || token.length < 10 || token.length > 2048) {
      return res.status(400).json({ error: 'Invalid QR token format.' });
    }
    if (!isNonEmptyId(studentUid)) {
      return res.status(400).json({ error: 'Valid studentUid is required.' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex').slice(0, 32);
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== 'CEMSQR') {
      return res.json({
        valid: false,
        status: 'flagged',
        flagReason: 'MALFORMED_QR_TOKEN',
        tokenHash,
        verifiedAt: Date.now(),
      });
    }

    const [, encodedData, providedSig] = parts;
    const expectedSig = signPayload(encodedData);
    if (!timingSafeMatch(providedSig, expectedSig)) {
      return res.json({
        valid: false,
        status: 'flagged',
        flagReason: 'INVALID_OR_TAMPERED_QR_SIGNATURE',
        tokenHash,
        verifiedAt: Date.now(),
      });
    }

    let payload: QrPayload;
    try {
      payload = JSON.parse(Buffer.from(encodedData, 'base64url').toString('utf8')) as QrPayload;
    } catch {
      return res.json({
        valid: false,
        status: 'flagged',
        flagReason: 'CORRUPT_QR_PAYLOAD',
        tokenHash,
        verifiedAt: Date.now(),
      });
    }

    const now = Date.now();

    if (isNonEmptyId(institutionId) && payload.institutionId !== 'default_inst' && payload.institutionId !== institutionId) {
      return res.json({
        valid: false,
        status: 'flagged',
        flagReason: 'CROSS_INSTITUTION_QR_REJECTED',
        eventId: payload.eventId,
        sessionId: payload.sessionId,
        tokenHash,
        verifiedAt: now,
      });
    }

    if (isNonEmptyId(eventId) && payload.eventId !== eventId) {
      return res.json({
        valid: false,
        status: 'flagged',
        flagReason: 'EVENT_ID_MISMATCH',
        eventId: payload.eventId,
        sessionId: payload.sessionId,
        tokenHash,
        verifiedAt: now,
      });
    }
    if (isNonEmptyId(sessionId) && payload.sessionId !== sessionId) {
      return res.json({
        valid: false,
        status: 'flagged',
        flagReason: 'SESSION_ID_MISMATCH',
        eventId: payload.eventId,
        sessionId: payload.sessionId,
        tokenHash,
        verifiedAt: now,
      });
    }

    // Enforce server-generated 10s expiration window
    if (now > payload.expiresAt || now < payload.issuedAt - 3000) {
      return res.json({
        valid: false,
        status: 'flagged',
        flagReason: 'EXPIRED_QR_TOKEN (10s window elapsed)',
        eventId: payload.eventId,
        sessionId: payload.sessionId,
        tokenHash,
        verifiedAt: now,
      });
    }

    // Prevent token reuse by the same student
    const jtiStudentKey = `${payload.jti}:${studentUid}`;
    if (usedTokenPerStudent.has(jtiStudentKey)) {
      return res.json({
        valid: false,
        status: 'flagged',
        flagReason: 'TOKEN_ALREADY_CONSUMED',
        eventId: payload.eventId,
        sessionId: payload.sessionId,
        tokenHash,
        verifiedAt: now,
      });
    }

    // Prevent duplicate attendance in the same session
    const replayKey = `${payload.sessionId}:${studentUid}`;
    if (studentSessionVerified.has(replayKey)) {
      return res.json({
        valid: false,
        status: 'flagged',
        flagReason: 'DUPLICATE_SESSION_ATTENDANCE',
        eventId: payload.eventId,
        sessionId: payload.sessionId,
        tokenHash,
        verifiedAt: now,
      });
    }

    // Optional GPS Radius Verification Layer
    let distanceMeters = 0;
    const checkGps = payload.requireGps && (payload.gpsLat !== 0 || payload.gpsLng !== 0);
    if (checkGps) {
      if (typeof studentLat !== 'number' || typeof studentLng !== 'number' || !Number.isFinite(studentLat) || !Number.isFinite(studentLng)) {
        return res.json({
          valid: false,
          status: 'flagged',
          flagReason: 'GPS_LOCATION_REQUIRED_FOR_SESSION',
          eventId: payload.eventId,
          sessionId: payload.sessionId,
          tokenHash,
          verifiedAt: now,
        });
      }
      distanceMeters = haversineDistanceMeters(studentLat, studentLng, payload.gpsLat, payload.gpsLng);
      if (distanceMeters > payload.allowedRadiusMeters) {
        return res.json({
          valid: false,
          status: 'flagged',
          flagReason: `GPS_OUT_OF_RANGE (${distanceMeters}m > ${payload.allowedRadiusMeters}m allowed)`,
          distanceMeters,
          eventId: payload.eventId,
          sessionId: payload.sessionId,
          tokenHash,
          verifiedAt: now,
        });
      }
    }

    usedTokenPerStudent.set(jtiStudentKey, now);
    studentSessionVerified.set(replayKey, now);

    return res.json({
      valid: true,
      status: 'present',
      eventId: payload.eventId,
      sessionId: payload.sessionId,
      distanceMeters,
      tokenHash,
      verifiedAt: now,
    });
  });

  // ------------------------------------------------------------------
  // METHOD B: Student Personal Opaque QR Pass + Club Scanner Validation
  // ------------------------------------------------------------------
  app.post('/api/student-pass/issue', (req, res) => {
    const { studentUid, institutionId, studentName, studentId } = req.body ?? {};
    if (!isNonEmptyId(studentUid) || !isNonEmptyId(institutionId)) {
      return res.status(400).json({ error: 'Valid studentUid and institutionId are required.' });
    }
    const cleanName = typeof studentName === 'string' ? studentName.trim().slice(0, 120) : 'Student';
    const cleanSid = typeof studentId === 'string' ? studentId.trim().slice(0, 40) : '';

    pruneMemoryStores();
    const now = Date.now();
    const jti = crypto.randomUUID().replace(/-/g, '');
    const subRef = crypto.createHmac('sha256', QR_SIGNING_SECRET).update(`${studentUid}:${jti}`).digest('hex').slice(0, 16);

    // Opaque credential contains NO email, password, or raw UID
    const opaquePayload: StudentPassOpaquePayload = {
      jti,
      subRef,
      institutionId,
      issuedAt: now,
      expiresAt: now + STUDENT_PASS_TTL_MS,
    };

    const encodedData = Buffer.from(JSON.stringify(opaquePayload), 'utf8').toString('base64url');
    const signature = signPayload(encodedData);
    const token = `CEMSPASS.${encodedData}.${signature}`;

    studentPassStore.set(jti, {
      studentUid,
      institutionId,
      studentName: cleanName,
      studentId: cleanSid,
      expiresAt: opaquePayload.expiresAt,
    });

    return res.json({
      token,
      jti,
      issuedAt: opaquePayload.issuedAt,
      expiresAt: opaquePayload.expiresAt,
      ttlSeconds: Math.round(STUDENT_PASS_TTL_MS / 1000),
    });
  });

  app.post('/api/student-pass/verify', (req, res) => {
    const { token, institutionId, eventId, sessionId } = req.body ?? {};
    if (typeof token !== 'string' || token.length < 10 || token.length > 2048) {
      return res.status(400).json({ error: 'Invalid student QR pass token format.' });
    }
    if (!isNonEmptyId(institutionId) || !isNonEmptyId(eventId) || !isNonEmptyId(sessionId)) {
      return res.status(400).json({ error: 'institutionId, eventId, and sessionId are required.' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex').slice(0, 32);
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== 'CEMSPASS') {
      return res.status(400).json({ valid: false, error: 'Malformed student QR pass credential.' });
    }

    const [, encodedData, providedSig] = parts;
    const expectedSig = signPayload(encodedData);
    if (!timingSafeMatch(providedSig, expectedSig)) {
      return res.status(403).json({ valid: false, error: 'Invalid or tampered student QR pass signature.' });
    }

    let payload: StudentPassOpaquePayload;
    try {
      payload = JSON.parse(Buffer.from(encodedData, 'base64url').toString('utf8')) as StudentPassOpaquePayload;
    } catch {
      return res.status(400).json({ valid: false, error: 'Corrupt student pass payload.' });
    }

    const now = Date.now();
    if (now > payload.expiresAt) {
      return res.status(410).json({ valid: false, error: 'Student QR pass expired. Ask student to refresh pass.' });
    }

    if (payload.institutionId !== institutionId) {
      return res.status(403).json({ valid: false, error: 'Cross-institution student QR pass rejected.' });
    }

    const entry = studentPassStore.get(payload.jti);
    if (!entry) {
      return res.status(410).json({ valid: false, error: 'Pass session not found or already expired. Ask student to refresh.' });
    }

    const replayKey = `${sessionId}:${entry.studentUid}`;
    if (studentSessionVerified.has(replayKey)) {
      return res.status(409).json({
        valid: false,
        error: `${entry.studentName} is already marked present for this session.`,
      });
    }

    studentSessionVerified.set(replayKey, now);

    return res.json({
      valid: true,
      studentUid: entry.studentUid,
      studentName: entry.studentName,
      studentId: entry.studentId,
      institutionId: entry.institutionId,
      tokenHash,
      verifiedAt: now,
    });
  });

  // ------------------------------------------------------------------
  // Certificate Eligibility Calculation (Configurable Institution Policy)
  // ------------------------------------------------------------------
  app.post('/api/certificates/evaluate-eligibility', (req, res) => {
    const { sessions, attendanceRecords, policy } = req.body ?? {};
    if (!Array.isArray(sessions) || !Array.isArray(attendanceRecords)) {
      return res.status(400).json({ error: 'sessions and attendanceRecords arrays are required.' });
    }

    const minPracticePercent =
      policy && typeof policy.practiceMinPercent === 'number' && Number.isFinite(policy.practiceMinPercent)
        ? Math.max(0, Math.min(100, policy.practiceMinPercent))
        : 75;
    const requireEventDay =
      policy && typeof policy.requireEventDayPresent === 'boolean' ? policy.requireEventDayPresent : true;

    const validSessions = sessions.filter((s) => s && s.status !== 'cancelled');
    const practiceSessions = validSessions.filter((s) => s.sessionType === 'practice');
    const eventDaySessions = validSessions.filter((s) => s.sessionType === 'event_day');

    const presentSessionIds = new Set(
      attendanceRecords
        .filter((a) => a && a.status === 'present' && typeof a.sessionId === 'string')
        .map((a) => a.sessionId)
    );

    const totalValidPracticeSessions = practiceSessions.length;
    const attendedPracticeSessions = practiceSessions.filter((s) => presentSessionIds.has(s.id)).length;

    let attendancePercentage = 100;
    let practiceSatisfied = true;
    if (totalValidPracticeSessions > 0) {
      attendancePercentage = Math.round((attendedPracticeSessions / totalValidPracticeSessions) * 1000) / 10;
      practiceSatisfied = attendancePercentage >= minPracticePercent;
    }

    let eventDayStatus: 'present' | 'absent' | 'not_scheduled' = 'not_scheduled';
    let eventDayPresent = false;
    if (eventDaySessions.length > 0) {
      eventDayPresent = eventDaySessions.some((s) => presentSessionIds.has(s.id));
      eventDayStatus = eventDayPresent ? 'present' : 'absent';
    }

    const eventDayOk = requireEventDay ? eventDayPresent : true;
    const eligible = practiceSatisfied && eventDayOk;

    let reason = 'Eligible for digital certificate.';
    if (requireEventDay && !eventDayPresent) {
      reason =
        eventDayStatus === 'not_scheduled'
          ? 'No Event Day session scheduled or marked present yet.'
          : 'Event Day attendance must be marked Present.';
    } else if (!practiceSatisfied) {
      reason = `Practice attendance is ${attendancePercentage}% (minimum ${minPracticePercent}% required).`;
    }

    return res.json({
      eligible,
      totalValidPracticeSessions,
      attendedPracticeSessions,
      attendancePercentage,
      eventDayStatus,
      minPracticePercent,
      requireEventDay,
      reason,
    });
  });

  app.post('/api/certificates/generate-id', (req, res) => {
    const { eventId, userId } = req.body ?? {};
    if (!isNonEmptyId(eventId) || !isNonEmptyId(userId)) {
      return res.status(400).json({ error: 'Valid eventId and userId are required.' });
    }
    const randomHex = crypto.randomBytes(4).toString('hex').toUpperCase();
    const year = new Date().getFullYear();
    const certificateCode = `CEMS-${year}-${randomHex}`;
    return res.json({ certificateCode });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(3000, '0.0.0.0', () => {
    console.log('CEMS server running on http://0.0.0.0:3000');
  });
}

startServer();
