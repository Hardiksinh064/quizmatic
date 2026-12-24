import type { AppState, Assessment, Question, Submission } from "../types";
import { buildSectionSummaries } from "../lib/storage";

const now = new Date();
const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();

const SEED_QUESTIONS: Question[] = [
  {
    id: "q_quant_1",
    type: "mcq",
    category: "Quantitative Aptitude",
    difficulty: "Medium",
    prompt:
      "A SaaS product has 400 paying customers at $50/month. If the price increases by 20% and 10% of customers churn, what is the new monthly recurring revenue (MRR)?",
    options: ["$21,000", "$21,600", "$22,000", "$24,000"],
    correctOptionIndices: [1],
    shortAnswer: "",
    explanation:
      "New price = $50 × 1.20 = $60. Remaining customers = 400 × 0.90 = 360. New MRR = 360 × $60 = $21,600.",
    marks: 2,
    timeSeconds: 75,
    source: "custom",
    roleTag: "Business Analyst",
    createdAt: daysAgo(14),
    updatedAt: daysAgo(14),
  },
  {
    id: "q_quant_2",
    type: "mcq",
    category: "Quantitative Aptitude",
    difficulty: "Easy",
    prompt:
      "Service A processes a batch in 6 hours and Service B processes the same batch in 3 hours. Running in parallel, how many hours will both services take together?",
    options: ["1.5 hours", "2 hours", "2.5 hours", "4.5 hours"],
    correctOptionIndices: [1],
    shortAnswer: "",
    explanation:
      "Combined rate = 1/6 + 1/3 = 1/2 batch per hour. Therefore, total time = 2 hours.",
    marks: 1,
    timeSeconds: 60,
    source: "custom",
    roleTag: "Software Engineer",
    createdAt: daysAgo(14),
    updatedAt: daysAgo(14),
  },
  {
    id: "q_logic_1",
    type: "mcq",
    category: "Logical Reasoning",
    difficulty: "Medium",
    prompt:
      "All deployed microservices pass integration checks. Some services written in Go are deployed microservices. Which statement must be true?",
    options: [
      "All Go services pass integration checks",
      "Some Go services pass integration checks",
      "No Go services fail integration checks",
      "Only Go services are deployed microservices",
    ],
    correctOptionIndices: [1],
    shortAnswer: "",
    explanation:
      "Because some Go services belong to deployed microservices, and all deployed microservices pass integration checks, those Go services must pass integration checks.",
    marks: 2,
    timeSeconds: 60,
    source: "custom",
    roleTag: "Software Engineer",
    createdAt: daysAgo(12),
    updatedAt: daysAgo(12),
  },
  {
    id: "q_logic_2",
    type: "short",
    category: "Abstract & Pattern",
    difficulty: "Easy",
    prompt: "Find the missing number in the sequence: 4, 9, 19, 39, 79, ?",
    options: [],
    correctOptionIndices: [],
    shortAnswer: "159",
    explanation:
      "Each term follows the rule (previous term × 2) + 1: 79 × 2 + 1 = 159.",
    marks: 1,
    timeSeconds: 45,
    source: "custom",
    roleTag: "General",
    createdAt: daysAgo(11),
    updatedAt: daysAgo(11),
  },
  {
    id: "q_code_1",
    type: "mcq",
    category: "Coding Logic",
    difficulty: "Medium",
    prompt:
      "What is the time complexity of looking up a key in a balanced binary search tree containing n elements?",
    options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
    correctOptionIndices: [1],
    shortAnswer: "",
    explanation:
      "Each comparison halves the remaining search space in a balanced BST, giving O(log n) lookup time.",
    marks: 2,
    timeSeconds: 45,
    source: "custom",
    roleTag: "Software Engineer",
    createdAt: daysAgo(10),
    updatedAt: daysAgo(10),
  },
  {
    id: "q_code_2",
    type: "multi",
    category: "Technical Fundamentals",
    difficulty: "Hard",
    prompt:
      "Which of the following HTTP status codes indicate a client-side error rather than a server fault or redirect? (Select all that apply.)",
    options: [
      "401 Unauthorized",
      "302 Found",
      "409 Conflict",
      "502 Bad Gateway",
    ],
    correctOptionIndices: [0, 2],
    shortAnswer: "",
    explanation:
      "4xx status codes represent client errors (401 and 409). 302 is a redirection and 502 is a server/gateway error.",
    marks: 3,
    timeSeconds: 60,
    source: "custom",
    roleTag: "Software Engineer",
    createdAt: daysAgo(9),
    updatedAt: daysAgo(9),
  },
  {
    id: "q_data_1",
    type: "mcq",
    category: "Data Interpretation",
    difficulty: "Medium",
    prompt:
      "Quarterly support tickets resolved:\nQ1: 1,200 (80% within SLA)\nQ2: 1,500 (84% within SLA)\nHow many MORE tickets were resolved within SLA in Q2 compared to Q1?",
    options: ["240", "300", "320", "360"],
    correctOptionIndices: [1],
    shortAnswer: "",
    explanation:
      "Q1 within SLA = 1,200 × 0.80 = 960. Q2 within SLA = 1,500 × 0.84 = 1,260. Difference = 1,260 − 960 = 300.",
    marks: 2,
    timeSeconds: 90,
    source: "custom",
    roleTag: "Business Analyst",
    createdAt: daysAgo(8),
    updatedAt: daysAgo(8),
  },
  {
    id: "q_data_2",
    type: "short",
    category: "Data Interpretation",
    difficulty: "Hard",
    prompt:
      "A funnel converts 25% of visitors to sign-ups and 40% of sign-ups to paid users. If a campaign brings 2,000 visitors, how many paid users should you expect?",
    options: [],
    correctOptionIndices: [],
    shortAnswer: "200",
    explanation:
      "Sign-ups = 2,000 × 0.25 = 500. Paid users = 500 × 0.40 = 200.",
    marks: 2,
    timeSeconds: 60,
    source: "custom",
    roleTag: "Business Analyst",
    createdAt: daysAgo(7),
    updatedAt: daysAgo(7),
  },
  {
    id: "q_verbal_1",
    type: "mcq",
    category: "Verbal Ability",
    difficulty: "Easy",
    prompt:
      "Choose the sentence that communicates a production incident update most clearly and objectively:",
    options: [
      "The servers mysteriously went down because of weird code, probably fixed soon.",
      "Checkout requests returned 503 errors from 10:12 to 10:28 UTC; rollback restored normal service.",
      "Things broke a bit earlier today and engineering looked into everything quickly.",
      "Someone pushed an issue that made users unhappy during the morning peak.",
    ],
    correctOptionIndices: [1],
    shortAnswer: "",
    explanation:
      "The second option specifies exact impact, timeframe, and resolution neutrally without blame or vagueness.",
    marks: 1,
    timeSeconds: 45,
    source: "custom",
    roleTag: "General",
    createdAt: daysAgo(6),
    updatedAt: daysAgo(6),
  },
  {
    id: "q_sit_1",
    type: "mcq",
    category: "Situational Judgment",
    difficulty: "Medium",
    prompt:
      "Two hours before a client release, you discover a minor UI alignment bug in a secondary settings screen and a confirmed edge-case bug in invoice totals. What should you do first?",
    options: [
      "Fix the UI alignment bug because it is faster to close",
      "Ship both unfixed and note them in next month's retrospective",
      "Prioritize the invoice calculation bug and notify the release lead of the trade-off",
      "Delay the release indefinitely without sharing impact details",
    ],
    correctOptionIndices: [2],
    shortAnswer: "",
    explanation:
      "Financial accuracy directly impacts customer trust and compliance. Addressing the high-severity bug and communicating transparently is best practice.",
    marks: 2,
    timeSeconds: 60,
    source: "custom",
    roleTag: "Software Engineer",
    createdAt: daysAgo(5),
    updatedAt: daysAgo(5),
  },
  {
    id: "q_multi_2",
    type: "multi",
    category: "Logical Reasoning",
    difficulty: "Medium",
    prompt:
      "A dashboard reports higher average order value (AOV) this month compared to last month. Which two explanations could mathematically produce a higher AOV even if total revenue stayed flat? (Select all that apply.)",
    options: [
      "Fewer orders were placed, skewed toward higher-priced bundles",
      "Refunds doubled across all product tiers",
      "Low-value accessory orders dropped significantly",
      "Every customer bought the exact same item as last month",
    ],
    correctOptionIndices: [0, 2],
    shortAnswer: "",
    explanation:
      "AOV = Total Revenue ÷ Total Orders. Reducing low-value or total order count while keeping revenue constant increases AOV.",
    marks: 2,
    timeSeconds: 75,
    source: "custom",
    roleTag: "Business Analyst",
    createdAt: daysAgo(4),
    updatedAt: daysAgo(4),
  },
  {
    id: "q_quant_3",
    type: "mcq",
    category: "Quantitative Aptitude",
    difficulty: "Hard",
    prompt:
      "A fair coin is tossed 3 times. What is the probability of getting at least 2 heads?",
    options: ["1/4", "3/8", "1/2", "5/8"],
    correctOptionIndices: [2],
    shortAnswer: "",
    explanation:
      "There are 8 equally likely outcomes. Exactly 2 heads occurs 3 ways (HHT, HTH, THH) and 3 heads occurs 1 way (HHH). Total = 4/8 = 1/2.",
    marks: 3,
    timeSeconds: 75,
    source: "custom",
    roleTag: "General",
    createdAt: daysAgo(3),
    updatedAt: daysAgo(3),
  },
];

const SEED_ASSESSMENTS: Assessment[] = [
  {
    id: "asmt_swe_grad",
    code: "RC-SWE204",
    title: "Software Engineer — Aptitude Round 1",
    role: "Software Engineer",
    department: "Engineering",
    experienceLevel: "Junior (1–2 yrs)",
    description:
      "Core screening round evaluating analytical reasoning, algorithmic fundamentals, quantitative speed, and engineering judgment.",
    instructions:
      "Read each question carefully. Single-choice questions have one correct answer; multi-select questions require selecting every correct option to earn credit. Avoid switching browser tabs during the test.",
    status: "active",
    durationMinutes: 20,
    passingPercentage: 65,
    negativeMarkingEnabled: false,
    negativePenalty: 0.25,
    shuffleQuestions: false,
    shuffleOptions: false,
    showResultsAfterSubmit: true,
    questionIds: [
      "q_quant_2",
      "q_logic_1",
      "q_logic_2",
      "q_code_1",
      "q_code_2",
      "q_verbal_1",
      "q_sit_1",
      "q_quant_3",
    ],
    createdAt: daysAgo(12),
    updatedAt: daysAgo(2),
  },
  {
    id: "asmt_ba_data",
    code: "RC-BA108",
    title: "Business Analyst — Data & Logic Round",
    role: "Business Analyst",
    department: "Analytics & Operations",
    experienceLevel: "Mid-Level (3–5 yrs)",
    description:
      "Structured assessment focused on SaaS metrics, SLA data interpretation, probability, and logical root-cause thinking.",
    instructions:
      "Calculators are permitted for data interpretation items. Enter exact numerical values for short-answer questions without units or commas.",
    status: "active",
    durationMinutes: 15,
    passingPercentage: 70,
    negativeMarkingEnabled: true,
    negativePenalty: 0.25,
    shuffleQuestions: false,
    shuffleOptions: false,
    showResultsAfterSubmit: true,
    questionIds: [
      "q_quant_1",
      "q_data_1",
      "q_data_2",
      "q_multi_2",
      "q_logic_2",
      "q_quant_3",
    ],
    createdAt: daysAgo(9),
    updatedAt: daysAgo(1),
  },
];

function makeSampleSubmission(params: {
  id: string;
  assessment: Assessment;
  candidateName: string;
  candidateEmail: string;
  daysOffset: number;
  timeSpentSeconds: number;
  tabSwitchCount: number;
  wrongQuestionIds: string[];
  unansweredIds?: string[];
}): Submission {
  const {
    id,
    assessment,
    candidateName,
    candidateEmail,
    daysOffset,
    timeSpentSeconds,
    tabSwitchCount,
    wrongQuestionIds,
    unansweredIds = [],
  } = params;

  const penalty = assessment.negativeMarkingEnabled ? assessment.negativePenalty : 0;
  let total = 0;
  let maxMarks = 0;

  const items = assessment.questionIds
    .map((qid) => SEED_QUESTIONS.find((q) => q.id === qid))
    .filter((q): q is Question => Boolean(q))
    .map((q) => {
      maxMarks += q.marks;
      const isUnanswered = unansweredIds.includes(q.id);
      const isWrong = wrongQuestionIds.includes(q.id);
      const status = isUnanswered ? "unanswered" : isWrong ? "incorrect" : "correct";
      const awardedMarks = isUnanswered ? 0 : isWrong ? -penalty : q.marks;
      total += awardedMarks;

      const selectedOptionIndices =
        q.type === "short" || isUnanswered
          ? []
          : isWrong
          ? [(q.correctOptionIndices[0] + 1) % Math.max(1, q.options.length)]
          : q.correctOptionIndices;
      const shortAnswerText =
        q.type !== "short" || isUnanswered
          ? ""
          : isWrong
          ? "0"
          : q.shortAnswer;

      return {
        questionId: q.id,
        prompt: q.prompt,
        type: q.type,
        category: q.category,
        difficulty: q.difficulty,
        options: q.options,
        correctOptionIndices: q.correctOptionIndices,
        shortAnswer: q.shortAnswer,
        explanation: q.explanation,
        maxMarks: q.marks,
        awardedMarks: Number(awardedMarks.toFixed(2)),
        selectedOptionIndices,
        shortAnswerText,
        status: status as "correct" | "incorrect" | "unanswered",
      };
    });

  const clampedTotal = Number(Math.max(0, total).toFixed(2));
  const percentage =
    maxMarks > 0 ? Number(((clampedTotal / maxMarks) * 100).toFixed(1)) : 0;

  return {
    id,
    assessmentId: assessment.id,
    assessmentTitle: assessment.title,
    assessmentRole: assessment.role,
    candidateName,
    candidateEmail,
    startedAt: daysAgo(daysOffset),
    submittedAt: daysAgo(daysOffset),
    timeSpentSeconds,
    totalMarks: clampedTotal,
    maxMarks,
    percentage,
    passingPercentage: assessment.passingPercentage,
    passed: percentage >= assessment.passingPercentage,
    tabSwitchCount,
    items,
    sections: buildSectionSummaries(items),
  };
}

export const INITIAL_SEED_STATE: AppState = {
  companyName: "Northwind Hiring",
  questions: SEED_QUESTIONS,
  assessments: SEED_ASSESSMENTS,
  submissions: [
    makeSampleSubmission({
      id: "sub_sample_1",
      assessment: SEED_ASSESSMENTS[0],
      candidateName: "Priya Nair",
      candidateEmail: "priya.nair@example.com",
      daysOffset: 3,
      timeSpentSeconds: 942,
      tabSwitchCount: 0,
      wrongQuestionIds: ["q_quant_3"],
    }),
    makeSampleSubmission({
      id: "sub_sample_2",
      assessment: SEED_ASSESSMENTS[0],
      candidateName: "Marcus Bennett",
      candidateEmail: "m.bennett@example.com",
      daysOffset: 2,
      timeSpentSeconds: 1085,
      tabSwitchCount: 1,
      wrongQuestionIds: ["q_code_2", "q_logic_1", "q_quant_3"],
    }),
    makeSampleSubmission({
      id: "sub_sample_3",
      assessment: SEED_ASSESSMENTS[1],
      candidateName: "Elena Kowalski",
      candidateEmail: "elena.k@example.com",
      daysOffset: 1,
      timeSpentSeconds: 764,
      tabSwitchCount: 0,
      wrongQuestionIds: ["q_data_2"],
    }),
  ],
};
