import mongoose from 'mongoose';
import { ROLES } from '../config/permissions.js';

const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true },
    phone: { type: String, trim: true }, // digits only; this is the sign-in password for people added by an admin
    jobRole: { type: String, trim: true, default: '' },
    tech: { type: String, trim: true, default: '' },
    resumeAt: Date, // when the candidate submitted their resume; tests stay hidden until then
    mustChangePassword: { type: Boolean, default: true },
    active: { type: Boolean, default: true },
    createdBy: ref('User'),
  },
  { timestamps: true }
);

const questionSchema = new Schema(
  {
    role: { type: String, required: true, index: true },
    tech: { type: String, required: true, trim: true },
    type: { type: String, enum: ['mcq', 'text'], default: 'mcq' },
    text: { type: String, required: true },
    options: [String],
    // Never sent to candidates: excluded unless explicitly selected with +answerIndex
    answerIndex: { type: Number, select: false },
    marks: { type: Number, default: 1, min: 1 },
  },
  { timestamps: true }
);

const testSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    role: { type: String, required: true },
    techs: [String],
    count: { type: Number, default: 5, min: 1 },
    duration: { type: Number, default: 15, min: 1 }, // minutes
    maxStrikes: { type: Number, default: 3, min: 1, max: 10 }, // test closes on this violation
    camera: { type: Boolean, default: true },
    fullscreen: { type: Boolean, default: true },
    startsAt: Date, // candidates can sign in earlier, but the test only appears from this time
    interviewer: ref('User'),
    createdBy: ref('User'),
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const attemptSchema = new Schema(
  {
    test: { ...ref('Test'), required: true },
    candidate: { ...ref('User'), required: true, index: true },
    status: { type: String, enum: ['invited', 'in_progress', 'submitted', 'terminated'], default: 'invited' },
    // Optional per-candidate overrides set when inviting (blank = use the test's own settings)
    techs: [String],
    duration: { type: Number, min: 1 },
    startsAt: Date,
    questions: [ref('Question')],
    answers: { type: Map, of: Schema.Types.Mixed, default: {} },
    marks: { type: Map, of: Number, default: {} }, // interviewer marks for written answers
    strikes: { type: Number, default: 0 },
    lastStrikeAt: Date,
    events: [{ t: { type: Date, default: Date.now }, kind: String, detail: String, _id: false }],
    startedAt: Date,
    deadline: Date,
    lastBeat: Date,
    endedAt: Date,
    endReason: String,
    score: Number,
    total: Number,
    verdict: { type: String, enum: ['', 'Shortlist', 'Hold', 'Reject'], default: '' },
    feedback: String,
    reviewedBy: ref('User'),
    invitedBy: ref('User'),
  },
  { timestamps: true, toJSON: { flattenMaps: true } } // send answers/marks as plain objects
);

const snapshotSchema = new Schema({
  attempt: { ...ref('Attempt'), index: true },
  t: { type: Date, default: Date.now },
  tag: String,
  contentType: { type: String, default: 'image/jpeg' },
  data: Buffer,
});

const emailLogSchema = new Schema(
  {
    to: String,
    subject: String,
    kind: String,
    text: String,
    status: { type: String, enum: ['sent', 'logged', 'failed'] },
    error: String,
    messageId: String,
    sentBy: ref('User'),
  },
  { timestamps: true }
);

// Kept apart from the user record so listing people never loads the files.
const resumeSchema = new Schema({
  user: { ...ref('User'), required: true, unique: true },
  filename: String,
  contentType: String,
  size: Number,
  data: Buffer,
  uploadedAt: { type: Date, default: Date.now },
});
const jobRoleSchema = new Schema({ name: { type: String, required: true, unique: true, trim: true } }, { timestamps: true });
export const JobRole = model('JobRole', jobRoleSchema);
export const Resume = model('Resume', resumeSchema);
export const User = model('User', userSchema);
export const Question = model('Question', questionSchema);
export const Test = model('Test', testSchema);
export const Attempt = model('Attempt', attemptSchema);
export const Snapshot = model('Snapshot', snapshotSchema);
export const EmailLog = model('EmailLog', emailLogSchema);
