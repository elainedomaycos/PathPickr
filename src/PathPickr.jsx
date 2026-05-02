
import { useState, useRef, useEffect, useCallback } from "react";

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_API_KEY = import.meta.env?.VITE_ANTHROPIC_API_KEY || "";
const ANTHROPIC_MODEL = import.meta.env?.VITE_ANTHROPIC_MODEL || "claude-sonnet-4-20250514";
const DEMO_MODE = !ANTHROPIC_API_KEY || ANTHROPIC_API_KEY === "replace_with_your_anthropic_api_key";

const QUIZ_QUESTIONS = [
  {
    id: "strand",
    q: "Which academic background fits you best?",
    opts: ["STEM / Science & Math", "Business & Economics", "Humanities & Social Sciences", "Technical / Vocational", "General Studies", "Arts & Design", "Still exploring / Not sure"],
  },
  {
    id: "interest",
    q: "Which area excites you most?",
    opts: [
      "Technology & Programming",
      "Business & Finance",
      "Health & Medicine",
      "Arts, Media & Communication",
      "Education & Social Work",
      "Engineering & Architecture",
      "Science & Research",
    ],
  },
  {
    id: "skill",
    q: "What's your strongest skill?",
    opts: [
      "Logical / analytical thinking",
      "Creative & artistic expression",
      "Communication & people skills",
      "Math & numbers",
      "Leadership & management",
      "Hands-on / technical work",
      "Writing & storytelling",
    ],
  },
  {
    id: "workstyle",
    q: "How do you prefer to work?",
    opts: [
      "Independently & focused",
      "In a team / collaborative",
      "Helping or teaching others",
      "Mix of field & desk work",
      "Creative with freedom",
      "Following structured processes",
    ],
  },
  {
    id: "goal",
    q: "What matters most to you in a career?",
    opts: [
      "High salary & financial security",
      "Work-life balance",
      "Making a social impact",
      "Career growth & prestige",
      "Job stability",
      "Creative freedom",
      "Entrepreneurship opportunities",
    ],
  },
];

// ─── AGENT SYSTEM PROMPTS ─────────────────────────────────────────────────────
const AGENTS = {
  assessment: `You are the PathPickr Assessment Agent. 
Given quiz answers from an international student, output a JSON object (no markdown) with keys:
skillStrengths (array of 3 strings), interestClusters (array of 3 strings), 
personalityTraits (array of 3 strings), summary (one sentence in friendly global English).
Be concise and specific.`,

  pathRecommendation: `You are the PathPickr Path Recommendation Agent for international students.
Given a user profile JSON, recommend exactly 3 career paths.
Output JSON (no markdown) with key "paths": array of 3 objects each having:
  course (e.g. "Computer Science"), career (e.g. "Software Developer"), school_type ("University / College / Online pathway"),
  possible_universities (array of 4 universities or colleges known for related programs),
  reasoning (2 sentences), strand_fit (relevant academic background), confidence (integer 60-99).
Order by best match first.`,

  marketIntel: `You are the PathPickr Global Market Intelligence Agent.
Given a career name, output JSON (no markdown) with:
  demand ("High"|"Moderate"|"Low"), trend ("Growing"|"Stable"|"Declining"),
  avg_salary_min (integer USD/year), avg_salary_max (integer USD/year),
  top_employers (array of 4 international companies/orgs),
  in_demand_skills (array of 4 strings), outlook (2 sentences about the global job market for this career).`,

  roadmap: `You are the PathPickr Career Roadmap Agent for international students.
Given a course + career, output JSON (no markdown) with key "milestones": array of objects:
  year (string like "Year 1"), title (string), actions (array of 3-4 short strings).
Cover: college years (1-4), board/licensure if needed, first job, 3-year mark.
Keep actions short, practical, and globally relevant.`,

  adaptiveFeedback: `You are the PathPickr Adaptive Feedback Agent.
The user wants to change something about their career recommendations.
Given a user message and their current top path, suggest an adjusted top path.
Output JSON (no markdown): course, career, reasoning (2 sentences), confidence (integer).`,

  whatIf: `You are the PathPickr What-If Simulation Agent for international students.
Compare two careers side-by-side.
Output JSON (no markdown) with key "comparison": object with fields:
  time_to_employment (each: string), difficulty ("Easy"|"Moderate"|"Hard"),
  avg_salary (each: string in USD/year), growth_outlook (each: string),
  pros (each: array of 3 strings), cons (each: array of 3 strings).
Keys for each career: career_a and career_b.`,
};

// ─── API CALL ─────────────────────────────────────────────────────────────────
function demoAgent(systemPrompt, userContent) {
  const lowerPrompt = systemPrompt.toLowerCase();
  const lowerContent = userContent.toLowerCase();
  const prefersCreative = lowerContent.includes("creative") || lowerContent.includes("arts") || lowerContent.includes("media");
  const prefersPeople = lowerContent.includes("communication") || lowerContent.includes("helping") || lowerContent.includes("people");

  if (lowerPrompt.includes("assessment agent")) {
    return {
      skillStrengths: prefersCreative ? ["Creative expression", "Storytelling", "Visual thinking"] : prefersPeople ? ["Communication", "Empathy", "Collaboration"] : ["Analytical thinking", "Problem solving", "Digital skills"],
      interestClusters: prefersCreative ? ["Media", "Design", "Communication"] : prefersPeople ? ["Education", "Service", "Community impact"] : ["Technology", "Business systems", "Research"],
      personalityTraits: ["Curious", "Practical", "Growth-oriented"],
      summary: "You seem ready for a path that balances your interests, strengths, and realistic opportunities in a global job market.",
    };
  }

  if (lowerPrompt.includes("path recommendation agent")) {
    return {
      paths: prefersCreative
        ? [
          { course: "Communication or Marketing", career: "Digital Content Strategist", school_type: "University / College / Online pathway", possible_universities: ["University of Southern California", "New York University", "University of Amsterdam", "University of Melbourne"], reasoning: "This fits your creative and communication interests while keeping strong demand in marketing, media, and online business teams. You can build a portfolio early through campus orgs, internships, and freelance projects.", strand_fit: "Humanities / Arts / Media", confidence: 91 },
          { course: "Interaction Design or Multimedia Arts", career: "UI/UX Designer", school_type: "University / College / Bootcamp", possible_universities: ["Carnegie Mellon University", "University of Washington", "Aalto University", "RMIT University"], reasoning: "UI/UX combines creativity with practical problem solving for apps and websites. It also gives you a flexible career path across tech, startups, agencies, and remote work.", strand_fit: "Arts / Design / Technology", confidence: 86 },
          { course: "Business or Entrepreneurship", career: "Brand Manager", school_type: "University / College", possible_universities: ["University of Pennsylvania", "London Business School", "National University of Singapore", "University of Toronto"], reasoning: "This path works if you enjoy creative strategy and business decisions. It can lead to marketing, product, or your own small business in the future.", strand_fit: "Business / General Studies", confidence: 80 },
        ]
        : prefersPeople
          ? [
            { course: "Psychology or Human Resources", career: "HR Specialist", school_type: "University / College", possible_universities: ["University of Michigan", "University College London", "University of British Columbia", "University of Sydney"], reasoning: "This path fits your people skills and interest in helping others in a structured workplace. It can grow into recruitment, learning and development, or organizational development.", strand_fit: "Social Sciences / Business", confidence: 90 },
            { course: "Education", career: "Teacher", school_type: "University / College", possible_universities: ["University College London", "University of Toronto", "University of Hong Kong", "University of Queensland"], reasoning: "Teaching is a strong match if you enjoy guiding and explaining things to others. It offers a clear credential path and stable opportunities across schools and learning centers.", strand_fit: "Humanities / Social Sciences", confidence: 84 },
            { course: "Social Work or Public Policy", career: "Community Program Officer", school_type: "University / College", possible_universities: ["Columbia University", "University of Oxford", "University of Melbourne", "University of Cape Town"], reasoning: "This is a good option if social impact matters most to you. It connects people skills with public service, NGOs, and community development programs.", strand_fit: "Social Sciences", confidence: 79 },
          ]
          : [
            { course: "Information Technology", career: "Software Developer", school_type: "University / College / Bootcamp", possible_universities: ["Massachusetts Institute of Technology", "Stanford University", "University of Waterloo", "National University of Singapore"], reasoning: "This path fits analytical thinking and interest in technology while offering strong global and remote job demand. You can start building employable skills through projects before graduation.", strand_fit: "STEM / Technical", confidence: 92 },
            { course: "Computer Science or Data Analytics", career: "Data Analyst", school_type: "University / College / Online pathway", possible_universities: ["Carnegie Mellon University", "University of California, Berkeley", "ETH Zurich", "University of Edinburgh"], reasoning: "Data work fits students who like patterns, logic, and practical business problems. It is useful across finance, ecommerce, healthcare, technology, and public sector teams.", strand_fit: "STEM / Business", confidence: 87 },
            { course: "Industrial Engineering or Operations", career: "Process Improvement Analyst", school_type: "University / College", possible_universities: ["Georgia Institute of Technology", "Purdue University", "Technical University of Munich", "University of Toronto"], reasoning: "This path blends systems thinking, operations, and business improvement. It is a strong fit for students who like solving workflow and efficiency problems.", strand_fit: "STEM / Business", confidence: 81 },
          ],
    };
  }

  if (lowerPrompt.includes("market intelligence agent")) {
    const career = userContent.replace("Career:", "").replace("for international students", "").trim();
    return {
      demand: career.includes("Developer") || career.includes("Data") || career.includes("UI/UX") ? "High" : "Moderate",
      trend: "Growing",
      avg_salary_min: career.includes("Teacher") ? 35000 : 50000,
      avg_salary_max: career.includes("Developer") ? 130000 : 95000,
      top_employers: ["Google", "Microsoft", "Accenture", "Startups / NGOs"],
      in_demand_skills: ["Communication", "Problem solving", "Digital literacy", "Portfolio building"],
      outlook: `${career} roles vary by country, but employers worldwide reward students who build practical experience early. Internships, certifications, and project portfolios can make a big difference after graduation.`,
    };
  }

  if (lowerPrompt.includes("roadmap agent")) {
    return {
      milestones: [
        { year: "Year 1", title: "Foundation", actions: ["Join a relevant student org", "Build study habits", "Start a simple portfolio project"] },
        { year: "Year 2", title: "Skill Building", actions: ["Take online certificates", "Practice core tools", "Find a mentor or senior student"] },
        { year: "Year 3", title: "Experience", actions: ["Apply for internships", "Create 2-3 portfolio pieces", "Attend career fairs or webinars"] },
        { year: "Year 4", title: "Job Readiness", actions: ["Prepare resume and LinkedIn", "Practice interviews", "Apply to entry-level roles"] },
        { year: "First Job", title: "Launch", actions: ["Learn workplace tools", "Ask for feedback", "Track achievements for promotion"] },
      ],
    };
  }

  if (lowerPrompt.includes("adaptive feedback agent")) {
    return {
      course: prefersCreative ? "BA Communication" : prefersPeople ? "BS Psychology" : "BS Information Technology",
      career: prefersCreative ? "Digital Content Strategist" : prefersPeople ? "HR Specialist" : "Software Developer",
      reasoning: "Based on your feedback, this adjusted path better matches what you want to avoid and what you want more of. It keeps the recommendation practical for international career opportunities.",
      confidence: 86,
    };
  }

  return {
    comparison: {
      career_a: {
        time_to_employment: "6-12 months after graduation with internships or portfolio",
        difficulty: "Moderate",
        avg_salary: "USD 45,000-95,000/year",
        growth_outlook: "Growing",
        pros: ["Good entry-level options", "Can build portfolio early", "Remote work potential"],
        cons: ["Competitive applications", "Needs continuous learning", "Portfolio quality matters"],
      },
      career_b: {
        time_to_employment: "6-18 months depending on credentials",
        difficulty: "Moderate",
        avg_salary: "USD 38,000-80,000/year",
        growth_outlook: "Stable",
        pros: ["Clear career ladder", "Useful across industries", "Strong local relevance"],
        cons: ["May require certifications", "Salary varies by employer", "Needs practical experience"],
      },
    },
  };
}

async function callAgent(systemPrompt, userContent, options = {}) {
  if (DEMO_MODE) {
    await new Promise(resolve => setTimeout(resolve, 450));
    return demoAgent(systemPrompt, userContent);
  }

  const res = await fetch(ANTHROPIC_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: options.model || ANTHROPIC_MODEL,
      max_tokens: options.maxTokens || 1000,
      temperature: options.temperature ?? 0.35,
      system: systemPrompt,
      messages: [{ role: "user", content: userContent }],
    }),
  });

  if (!res.ok) {
    const message = await res.text();
    throw new Error(`Claude request failed: ${message}`);
  }

  const data = await res.json();
  const text = data.content?.[0]?.text ?? "";
  try {
    const clean = text.replace(/```json|```/g, "").trim();
    return JSON.parse(clean);
  } catch {
    return { raw: text };
  }
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────
function ConfidenceBadge({ score }) {
  const color = score >= 85 ? "#22c55e" : score >= 70 ? "#f59e0b" : "#94a3b8";
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      background: color + "22", color, border: `1px solid ${color}55`,
      borderRadius: 20, padding: "2px 10px", fontSize: 12, fontWeight: 600,
    }}>
      ● {score}% match
    </span>
  );
}

function Tag({ children, color = "#6366f1" }) {
  return (
    <span style={{
      background: color + "18", color,
      border: `1px solid ${color}33`,
      borderRadius: 6, padding: "2px 8px", fontSize: 11, fontWeight: 500,
    }}>
      {children}
    </span>
  );
}

function Spinner() {
  return (
    <span style={{ display: "inline-block", width: 16, height: 16 }}>
      <svg viewBox="0 0 24 24" style={{ animation: "spin 0.9s linear infinite", width: 16, height: 16 }}>
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" strokeDasharray="31 63" />
      </svg>
    </span>
  );
}

function AgentBadge({ name, active }) {
  const colors = {
    Assessment: "#6366f1",
    "Path Rec.": "#0ea5e9",
    "Market Intel": "#f59e0b",
    Roadmap: "#22c55e",
    Adaptive: "#ec4899",
    Memory: "#8b5cf6",
  };
  const c = colors[name] || "#94a3b8";
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 5,
      background: active ? c + "22" : "transparent",
      color: active ? c : "#64748b",
      border: `1px solid ${active ? c + "55" : "#1e293b"}`,
      borderRadius: 20, padding: "3px 10px", fontSize: 11, fontWeight: 600,
      transition: "all 0.3s", whiteSpace: "nowrap",
    }}>
      {active && <Spinner />}
      {name}
    </span>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function PathPickr() {
  const [phase, setPhase] = useState("home"); // home|quiz|analyzing|results|detail|whatif|feedback
  const [answers, setAnswers] = useState({});
  const [qIndex, setQIndex] = useState(0);
  const [profile, setProfile] = useState(null);
  const [paths, setPaths] = useState([]);
  const [marketData, setMarketData] = useState({});
  const [roadmap, setRoadmap] = useState(null);
  const [selectedPath, setSelectedPath] = useState(null);
  const [activeAgents, setActiveAgents] = useState([]);
  const [agentLog, setAgentLog] = useState([]);
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [whatIfA, setWhatIfA] = useState("");
  const [whatIfB, setWhatIfB] = useState("");
  const [whatIfResult, setWhatIfResult] = useState(null);
  const [modelComparison, setModelComparison] = useState([]);
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [memory, setMemory] = useState([]);
  const feedbackRef = useRef();

  const log = (msg) => setAgentLog(p => [...p, { t: Date.now(), msg }]);
  const activateAgent = (name) => setActiveAgents(p => [...new Set([...p, name])]);
  const deactivateAgent = (name) => setActiveAgents(p => p.filter(a => a !== name));

  const handleAnswer = (val) => {
    const q = QUIZ_QUESTIONS[qIndex];
    const newAnswers = { ...answers, [q.id]: val };
    setAnswers(newAnswers);
    if (qIndex < QUIZ_QUESTIONS.length - 1) {
      setQIndex(qIndex + 1);
    } else {
      runAnalysis(newAnswers);
    }
  };

  const runAnalysis = async (ans) => {
    setPhase("analyzing");
    setAgentLog([]);
    setActiveAgents([]);
    setModelComparison([]);
    setErrorMsg("");

    try {
    // Step 1: Assessment Agent
    activateAgent("Assessment");
      log(`Assessment Agent: building profile with ${DEMO_MODE ? "preview responses" : ANTHROPIC_MODEL}...`);
    const userProfile = await callAgent(
      AGENTS.assessment,
      `Quiz answers: ${JSON.stringify(ans)}`
    );
    setProfile(userProfile);
    deactivateAgent("Assessment");
    log("Assessment Agent: profile ready ✓");

    // Memory
    setMemory(p => [...p, { type: "profile", data: userProfile, ts: new Date().toLocaleTimeString() }]);

    // Step 2: Path Recommendation Agent
    activateAgent("Path Rec.");
      log("Path Recommendation Agent: matching profile to global career paths...");
      const pathRes = await callAgent(
        AGENTS.pathRecommendation,
        `User profile: ${JSON.stringify(userProfile)}, Quiz: ${JSON.stringify(ans)}`
      );
      const pathList = pathRes.paths || [];
      setPaths(pathList);
      setModelComparison([{
        label: DEMO_MODE ? "Preview" : "Claude",
        deployment: DEMO_MODE ? "Local responses" : ANTHROPIC_MODEL,
        role: DEMO_MODE ? "Career guidance preview" : "Career guidance model",
        topCareer: pathList[0]?.career || "No top path",
        topConfidence: pathList[0]?.confidence || 0,
        latencyMs: null,
      }]);
    deactivateAgent("Path Rec.");
    log(`Path Recommendation Agent: ${pathList.length} paths found ✓`);

    // Step 3: Market Intelligence Agent (parallel-ish, sequential for demo)
    const mData = {};
    for (const p of pathList) {
      activateAgent("Market Intel");
      log(`Market Intel Agent: fetching data for ${p.career}...`);
        const m = await callAgent(AGENTS.marketIntel, `Career: ${p.career} for international students`);
      mData[p.career] = m;
      deactivateAgent("Market Intel");
    }
    setMarketData(mData);
    log("Market Intel Agent: all market data loaded ✓");

    setMemory(p => [...p, { type: "paths", data: pathList.map(x => x.career), ts: new Date().toLocaleTimeString() }]);

    setPhase("results");
    } catch (error) {
      setErrorMsg(error.message);
      setActiveAgents([]);
      log(`Claude API error: ${error.message}`);
      setPhase("results");
    }
  };

  const openDetail = async (path) => {
    setSelectedPath(path);
    setRoadmap(null);
    setPhase("detail");
    activateAgent("Roadmap");
    log(`Roadmap Agent: generating year-by-year plan for ${path.career}...`);
    const r = await callAgent(AGENTS.roadmap, `Course: ${path.course}, Career: ${path.career}`);
    setRoadmap(r);
    deactivateAgent("Roadmap");
    log("Roadmap Agent: roadmap complete ✓");
    setMemory(p => [...p, { type: "roadmap", data: path.career, ts: new Date().toLocaleTimeString() }]);
  };

  const submitFeedback = async () => {
    if (!feedbackMsg.trim() || !paths[0]) return;
    setLoading(true);
    activateAgent("Adaptive");
    log(`Adaptive Feedback Agent: recalculating based on: "${feedbackMsg}"...`);
    const res = await callAgent(
      AGENTS.adaptiveFeedback,
      `User feedback: "${feedbackMsg}". Current top path: ${JSON.stringify(paths[0])}`
    );
    setLoading(false);
    deactivateAgent("Adaptive");
    log("Adaptive Feedback Agent: new path suggested ✓");
    if (res.career) {
      setPaths(p => [{ ...p[0], ...res }, ...p.slice(1)]);
    }
    setFeedbackMsg("");
    setPhase("results");
  };

  const runWhatIf = async () => {
    if (!whatIfA || !whatIfB) return;
    setLoading(true);
    log(`What-If Agent: comparing ${whatIfA} vs ${whatIfB}...`);
    const res = await callAgent(
      AGENTS.whatIf,
      `Career A: ${whatIfA}, Career B: ${whatIfB}. Context: international students and global job markets.`
    );
    setWhatIfResult(res.comparison || res);
    setLoading(false);
    log("What-If Agent: simulation complete ✓");
  };

  // ─── STYLES ───────────────────────────────────────────────────────────────────
  const S = {
    app: {
      minHeight: "100vh",
      background: "#070d1a",
      color: "#e2e8f0",
      fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
      position: "relative",
      overflow: "hidden",
    },
    grid: {
      position: "fixed", inset: 0, opacity: 0.035,
      backgroundImage: `linear-gradient(#6366f1 1px, transparent 1px), linear-gradient(90deg, #6366f1 1px, transparent 1px)`,
      backgroundSize: "40px 40px", pointerEvents: "none",
    },
    glow: (color = "#6366f1", x = "50%", y = "30%", size = "600px") => ({
      position: "fixed", width: size, height: size,
      background: `radial-gradient(circle, ${color}18 0%, transparent 70%)`,
      left: x, top: y, transform: "translate(-50%,-50%)",
      pointerEvents: "none",
    }),
    wrap: { maxWidth: 860, margin: "0 auto", padding: "0 24px" },
    nav: {
      borderBottom: "1px solid #1e293b",
      padding: "16px 24px",
      display: "flex", alignItems: "center", justifyContent: "space-between",
      backdropFilter: "blur(12px)", background: "#070d1acc",
      position: "sticky", top: 0, zIndex: 100,
    },
    logo: { fontSize: 20, fontWeight: 800, letterSpacing: -0.5, color: "#fff" },
    card: {
      background: "#0f172a", border: "1px solid #1e293b",
      borderRadius: 16, padding: 24,
    },
    btn: (color = "#6366f1", full = false) => ({
      background: color,
      border: "none", borderRadius: 10,
      color: "#fff", fontWeight: 700, fontSize: 14,
      padding: "11px 22px", cursor: "pointer",
      width: full ? "100%" : "auto",
      transition: "opacity .2s, transform .15s",
    }),
    ghostBtn: {
      background: "transparent", border: "1px solid #1e293b",
      borderRadius: 10, color: "#94a3b8", fontWeight: 600, fontSize: 13,
      padding: "9px 18px", cursor: "pointer",
    },
    h1: { fontSize: 48, fontWeight: 900, letterSpacing: -2, lineHeight: 1.1, color: "#f8fafc" },
    h2: { fontSize: 26, fontWeight: 800, letterSpacing: -1, color: "#f1f5f9" },
    h3: { fontSize: 18, fontWeight: 700, color: "#e2e8f0" },
    muted: { fontSize: 14, color: "#64748b" },
    sm: { fontSize: 13, color: "#94a3b8" },
    pill: (color) => ({
      display: "inline-block",
      background: color + "22", color,
      border: `1px solid ${color}44`,
      borderRadius: 20, padding: "3px 12px",
      fontSize: 12, fontWeight: 600,
    }),
  };

  // ─── AGENT LOG SIDEBAR ────────────────────────────────────────────────────────
  const AgentSidebar = () => (
    <div style={{
      position: "fixed", right: 16, top: 80, width: 220,
      background: "#0a1628", border: "1px solid #1e293b",
      borderRadius: 12, padding: 14, zIndex: 50,
      maxHeight: "60vh", overflowY: "auto",
    }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: "#475569", letterSpacing: 1, marginBottom: 10 }}>
        AGENT ACTIVITY
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 10 }}>
        {["Assessment", "Path Rec.", "Market Intel", "Roadmap", "Adaptive", "Memory"].map(a => (
          <AgentBadge key={a} name={a} active={activeAgents.includes(a)} />
        ))}
      </div>
      <div style={{ borderTop: "1px solid #1e293b", paddingTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
        {agentLog.slice(-6).map((l, i) => (
          <div key={i} style={{ fontSize: 10, color: "#475569", lineHeight: 1.4 }}>
            <span style={{ color: "#334155" }}>›</span> {l.msg}
          </div>
        ))}
      </div>
    </div>
  );

  // ─── HOME ────────────────────────────────────────────────────────────────────
  if (phase === "home") return (
    <div style={S.app}>
      <div style={S.grid} />
      <div style={S.glow("#6366f1", "20%", "20%")} />
      <div style={S.glow("#0ea5e9", "80%", "60%", "400px")} />
      <nav style={S.nav}>
        <div style={S.logo}>
          <span style={{ color: "#6366f1" }}>Path</span>Pickr
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={S.sm}>AI Career Agents</span>
          {DEMO_MODE && (
            <span style={{
              color: "#94a3b8",
              border: "1px solid #334155",
              borderRadius: 20,
              padding: "2px 8px",
              fontSize: 11,
              fontWeight: 700,
            }}>
              Preview
            </span>
          )}
        </div>
      </nav>
      <div style={{ ...S.wrap, paddingTop: 80, paddingBottom: 80 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 20 }}>
          <div style={S.pill("#6366f1")}>Built for Students Worldwide</div>
          <h1 style={{ ...S.h1, fontSize: 56 }}>
            Find Your<br />
            <span style={{ color: "#6366f1" }}>Career Path</span>
          </h1>
          <p style={{ fontSize: 18, color: "#64748b", maxWidth: 520, lineHeight: 1.7 }}>
            An AI-powered system with 6 specialist agents that analyzes your skills, 
            interests, and global career opportunities to guide you — step by step.
          </p>
          <button style={{ ...S.btn("#6366f1"), fontSize: 16, padding: "14px 36px", marginTop: 12 }}
            onClick={() => { setPhase("quiz"); setQIndex(0); setAnswers({}); }}>
            Start Career Assessment →
          </button>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", marginTop: 16 }}>
            {["Top 3 Path Recommendations", "Global Market Intelligence", "Year-by-Year Roadmap", "What-If Simulator", "Skill Gap Detector", "Adaptive Feedback"].map(f => (
              <Tag key={f} color="#6366f1">{f}</Tag>
            ))}
          </div>
        </div>

        {/* Feature cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginTop: 64 }}>
          {[
            { icon: "🧠", title: "6 AI Agents", desc: "Assessment, Recommendation, Market Intel, Roadmap, Feedback & Memory agents using Claude" },
            { icon: "🌐", title: "Global Outlook", desc: "Designed around international education pathways, remote work, and globally transferable career skills" },
            { icon: "🗺️", title: "Adaptive Roadmap", desc: "Get a personalized year-by-year plan. Change your mind? The system recalculates instantly." },
          ].map(f => (
            <div key={f.title} style={S.card}>
              <div style={{ fontSize: 28, marginBottom: 10 }}>{f.icon}</div>
              <div style={{ fontWeight: 700, color: "#e2e8f0", marginBottom: 6 }}>{f.title}</div>
              <div style={S.sm}>{f.desc}</div>
            </div>
          ))}
        </div>
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  // ─── QUIZ ────────────────────────────────────────────────────────────────────
  if (phase === "quiz") {
    const q = QUIZ_QUESTIONS[qIndex];
    const progress = ((qIndex) / QUIZ_QUESTIONS.length) * 100;
    return (
      <div style={S.app}>
        <div style={S.grid} />
        <div style={S.glow("#6366f1", "50%", "30%", "500px")} />
        <nav style={S.nav}>
          <div style={S.logo}><span style={{ color: "#6366f1" }}>Path</span>Pickr</div>
          <button style={S.ghostBtn} onClick={() => setPhase("home")}>← Back</button>
        </nav>
        <div style={{ ...S.wrap, paddingTop: 60 }}>
          <div style={{ maxWidth: 560, margin: "0 auto" }}>
            {/* Progress */}
            <div style={{ marginBottom: 32 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={S.sm}>Question {qIndex + 1} of {QUIZ_QUESTIONS.length}</span>
                <span style={S.sm}>{Math.round(progress)}% complete</span>
              </div>
              <div style={{ height: 4, background: "#1e293b", borderRadius: 99 }}>
                <div style={{ height: "100%", width: `${progress}%`, background: "#6366f1", borderRadius: 99, transition: "width .4s ease" }} />
              </div>
            </div>

            <div style={{ ...S.card, marginBottom: 24 }}>
              <div style={{ fontSize: 11, color: "#6366f1", fontWeight: 700, letterSpacing: 1, marginBottom: 12 }}>
                ASSESSMENT AGENT
              </div>
              <h2 style={{ ...S.h2, marginBottom: 24, fontSize: 22 }}>{q.q}</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {q.opts.map(opt => (
                  <button key={opt}
                    style={{
                      background: "transparent", border: "1px solid #1e293b",
                      borderRadius: 10, color: "#94a3b8", fontWeight: 500, fontSize: 14,
                      padding: "13px 18px", cursor: "pointer", textAlign: "left",
                      transition: "all .2s",
                    }}
                    onMouseEnter={e => { e.target.style.borderColor = "#6366f1"; e.target.style.color = "#fff"; e.target.style.background = "#6366f111"; }}
                    onMouseLeave={e => { e.target.style.borderColor = "#1e293b"; e.target.style.color = "#94a3b8"; e.target.style.background = "transparent"; }}
                    onClick={() => handleAnswer(opt)}>
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  // ─── ANALYZING ───────────────────────────────────────────────────────────────
  if (phase === "analyzing") return (
    <div style={S.app}>
      <div style={S.grid} />
      <div style={S.glow("#6366f1", "50%", "40%", "800px")} />
      <nav style={S.nav}>
        <div style={S.logo}><span style={{ color: "#6366f1" }}>Path</span>Pickr</div>
      </nav>
      <AgentSidebar />
      <div style={{ ...S.wrap, paddingTop: 100, textAlign: "center" }}>
        <div style={{ fontSize: 40, marginBottom: 20 }}>
          <svg viewBox="0 0 48 48" width="56" height="56" style={{ animation: "spin 1.2s linear infinite", margin: "0 auto" }}>
            <circle cx="24" cy="24" r="20" stroke="#6366f1" strokeWidth="4" fill="none" strokeDasharray="62 126" />
          </svg>
        </div>
        <h2 style={{ ...S.h2, marginBottom: 10 }}>Agents are analyzing your profile</h2>
        <p style={S.muted}>6 specialist AI agents are working in parallel</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", marginTop: 28 }}>
          {["Assessment", "Path Rec.", "Market Intel", "Roadmap", "Adaptive", "Memory"].map(a => (
            <AgentBadge key={a} name={a} active={activeAgents.includes(a)} />
          ))}
        </div>
        <div style={{ marginTop: 36, ...S.card, maxWidth: 480, margin: "36px auto 0", textAlign: "left" }}>
          <div style={{ fontSize: 11, color: "#475569", fontWeight: 700, letterSpacing: 1, marginBottom: 10 }}>AGENT LOG</div>
          {agentLog.length === 0
            ? <div style={S.sm}>Initializing agents…</div>
            : agentLog.slice(-5).map((l, i) => (
              <div key={i} style={{ fontSize: 12, color: "#475569", padding: "3px 0", borderBottom: "1px solid #0f172a" }}>
                <span style={{ color: "#334155" }}>›</span> {l.msg}
              </div>
            ))
          }
        </div>
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  // ─── RESULTS ─────────────────────────────────────────────────────────────────
  if (phase === "results") return (
    <div style={S.app}>
      <div style={S.grid} />
      <div style={S.glow("#6366f1", "10%", "20%", "400px")} />
      <div style={S.glow("#0ea5e9", "90%", "70%", "300px")} />
      <nav style={S.nav}>
        <div style={S.logo}><span style={{ color: "#6366f1" }}>Path</span>Pickr</div>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={S.ghostBtn} onClick={() => setPhase("whatif")}>⚡ What-If</button>
          <button style={S.ghostBtn} onClick={() => setPhase("feedback")}>🔄 Refine</button>
          <button style={S.ghostBtn} onClick={() => { setPhase("home"); setAnswers({}); }}>← Home</button>
        </div>
      </nav>
      <AgentSidebar />

      <div style={{ ...S.wrap, paddingTop: 40, paddingBottom: 60 }}>
        {errorMsg && (
          <div style={{ ...S.card, marginBottom: 24, borderColor: "#ef444433", background: "#ef444408" }}>
            <div style={{ fontSize: 11, color: "#ef4444", fontWeight: 700, letterSpacing: 1, marginBottom: 10 }}>
              CLAUDE CONFIGURATION NEEDED
            </div>
            <div style={S.sm}>{errorMsg}</div>
          </div>
        )}

        {/* Profile summary */}
        {profile && (
          <div style={{ ...S.card, marginBottom: 24, borderColor: "#6366f133", background: "#6366f108" }}>
            <div style={{ fontSize: 11, color: "#6366f1", fontWeight: 700, letterSpacing: 1, marginBottom: 10 }}>YOUR PROFILE</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
              {(profile.skillStrengths || []).map(s => <Tag key={s} color="#6366f1">{s}</Tag>)}
              {(profile.interestClusters || []).map(s => <Tag key={s} color="#0ea5e9">{s}</Tag>)}
              {(profile.personalityTraits || []).map(s => <Tag key={s} color="#22c55e">{s}</Tag>)}
            </div>
            {profile.summary && <div style={S.sm}>{profile.summary}</div>}
          </div>
        )}

        <h2 style={{ ...S.h2, marginBottom: 6 }}>Your Top Career Paths</h2>
        <p style={{ ...S.muted, marginBottom: 24 }}>Ranked by match with your profile and global market demand</p>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {paths.map((p, i) => {
            const m = marketData[p.career] || {};
            const rankColors = ["#6366f1", "#0ea5e9", "#22c55e"];
            const rc = rankColors[i] || "#64748b";
            return (
              <div key={p.career} style={{ ...S.card, borderColor: rc + "33", position: "relative" }}>
                <div style={{ position: "absolute", top: -1, left: 24, background: rc, color: "#fff", fontSize: 10, fontWeight: 800, padding: "2px 10px", borderRadius: "0 0 6px 6px", letterSpacing: 1 }}>
                  #{i + 1} {i === 0 ? "BEST MATCH" : i === 1 ? "STRONG FIT" : "GOOD OPTION"}
                </div>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginTop: 14 }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                      <h3 style={S.h3}>{p.career}</h3>
                      <ConfidenceBadge score={p.confidence || 80} />
                    </div>
                    <div style={{ color: "#64748b", fontSize: 13, marginBottom: 10 }}>
                      {p.course} · {p.school_type} · Background: {p.strand_fit}
                    </div>
                    <div style={{ fontSize: 13, color: "#94a3b8", maxWidth: 480 }}>{p.reasoning}</div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end" }}>
                    {m.demand && (
                      <div style={S.pill(m.demand === "High" ? "#22c55e" : m.demand === "Moderate" ? "#f59e0b" : "#64748b")}>
                        {m.demand} Demand
                      </div>
                    )}
                    {m.avg_salary_min && (
                      <div style={{ fontSize: 12, color: "#64748b" }}>
                        ${m.avg_salary_min?.toLocaleString()}-${m.avg_salary_max?.toLocaleString()}/yr
                      </div>
                    )}
                    {m.trend && <div style={S.pill(m.trend === "Growing" ? "#0ea5e9" : "#64748b")}>{m.trend}</div>}
                  </div>
                </div>

                {/* Market skills */}
                {m.in_demand_skills && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 14, paddingTop: 14, borderTop: "1px solid #1e293b" }}>
                    <span style={{ ...S.muted, marginRight: 4 }}>Skills needed:</span>
                    {m.in_demand_skills.map(s => <Tag key={s} color="#f59e0b">{s}</Tag>)}
                  </div>
                )}

                {/* Top employers */}
                {m.top_employers && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                    <span style={{ ...S.muted, marginRight: 4 }}>Employers:</span>
                    {m.top_employers.map(e => <Tag key={e} color="#8b5cf6">{e}</Tag>)}
                  </div>
                )}

                {p.possible_universities && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                    <span style={{ ...S.muted, marginRight: 4 }}>Universities:</span>
                    {p.possible_universities.map(u => <Tag key={u} color="#0ea5e9">{u}</Tag>)}
                  </div>
                )}

                <div style={{ marginTop: 16, display: "flex", gap: 8 }}>
                  <button style={S.btn(rc)} onClick={() => openDetail(p)}>
                    View Roadmap →
                  </button>
                  <button style={S.ghostBtn} onClick={() => {
                    setWhatIfA(paths[0]?.career || "");
                    setWhatIfB(p.career);
                    setPhase("whatif");
                  }}>
                    Compare ⚡
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Memory Log */}
        {memory.length > 0 && (
          <div style={{ ...S.card, marginTop: 32, borderColor: "#8b5cf633" }}>
            <div style={{ fontSize: 11, color: "#8b5cf6", fontWeight: 700, letterSpacing: 1, marginBottom: 10 }}>
              🧠 MEMORY AGENT — Session History
            </div>
            {memory.map((m, i) => (
              <div key={i} style={{ fontSize: 12, color: "#475569", padding: "4px 0", borderBottom: "1px solid #0f172a" }}>
                [{m.ts}] {m.type === "profile" ? "Profile built from quiz" :
                  m.type === "paths" ? `Recommended: ${m.data.join(", ")}` :
                    `Roadmap generated for ${m.data}`}
              </div>
            ))}
          </div>
        )}
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  // ─── DETAIL / ROADMAP ─────────────────────────────────────────────────────────
  if (phase === "detail" && selectedPath) return (
    <div style={S.app}>
      <div style={S.grid} />
      <div style={S.glow("#22c55e", "80%", "20%", "400px")} />
      <nav style={S.nav}>
        <div style={S.logo}><span style={{ color: "#6366f1" }}>Path</span>Pickr</div>
        <button style={S.ghostBtn} onClick={() => setPhase("results")}>← Back to Results</button>
      </nav>
      <AgentSidebar />

      <div style={{ ...S.wrap, paddingTop: 40, paddingBottom: 60 }}>
        <div style={{ marginBottom: 28 }}>
          <div style={{ ...S.pill("#22c55e"), marginBottom: 12 }}>Career Roadmap</div>
          <h2 style={S.h2}>{selectedPath.career}</h2>
          <div style={{ color: "#64748b", marginTop: 4 }}>{selectedPath.course} · {selectedPath.strand_fit}</div>
        </div>

        {/* Skill Gap */}
        {marketData[selectedPath.career]?.in_demand_skills && (
          <div style={{ ...S.card, marginBottom: 24, borderColor: "#f59e0b33" }}>
            <div style={{ fontSize: 11, color: "#f59e0b", fontWeight: 700, letterSpacing: 1, marginBottom: 10 }}>
              SKILL GAP DETECTOR
            </div>
            <p style={{ ...S.sm, marginBottom: 10 }}>
              To become a <strong style={{ color: "#e2e8f0" }}>{selectedPath.career}</strong>, you need to develop these key skills:
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {marketData[selectedPath.career].in_demand_skills.map(s => (
                <div key={s} style={{ background: "#f59e0b11", border: "1px solid #f59e0b33", borderRadius: 8, padding: "8px 14px", fontSize: 13, color: "#f59e0b" }}>
                  ◎ {s}
                </div>
              ))}
            </div>
            {marketData[selectedPath.career].outlook && (
              <div style={{ ...S.sm, marginTop: 14, padding: "10px 14px", background: "#0f172a", borderRadius: 8 }}>
                📊 {marketData[selectedPath.career].outlook}
              </div>
            )}
          </div>
        )}

        {/* Roadmap Timeline */}
        {!roadmap ? (
          <div style={{ ...S.card, textAlign: "center", padding: 40 }}>
            <div style={{ marginBottom: 12 }}><Spinner /></div>
            <div style={S.sm}>Roadmap Agent is generating your plan…</div>
          </div>
        ) : (
          <div style={{ ...S.card }}>
            <div style={{ fontSize: 11, color: "#22c55e", fontWeight: 700, letterSpacing: 1, marginBottom: 20 }}>
              YEAR-BY-YEAR ROADMAP
            </div>
            <div style={{ position: "relative" }}>
              {/* Vertical line */}
              <div style={{ position: "absolute", left: 18, top: 0, bottom: 0, width: 2, background: "#1e293b", borderRadius: 99 }} />
              <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
                {(roadmap.milestones || []).map((m, i) => (
                  <div key={i} style={{ display: "flex", gap: 20 }}>
                    <div style={{
                      width: 36, height: 36, borderRadius: "50%",
                      background: "#22c55e", color: "#fff",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 11, fontWeight: 800, flexShrink: 0, zIndex: 1,
                    }}>
                      {i + 1}
                    </div>
                    <div style={{ paddingTop: 6 }}>
                      <div style={{ fontWeight: 700, color: "#e2e8f0", marginBottom: 4 }}>{m.year} — {m.title}</div>
                      <ul style={{ margin: 0, padding: "0 0 0 16px", listStyle: "disc" }}>
                        {(m.actions || []).map((a, j) => (
                          <li key={j} style={{ fontSize: 13, color: "#64748b", marginBottom: 3 }}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: 10, marginTop: 24 }}>
          <button style={S.btn("#6366f1")} onClick={() => setPhase("feedback")}>🔄 Refine My Path</button>
          <button style={S.btn("#0ea5e9")} onClick={() => setPhase("whatif")}>⚡ What-If Simulation</button>
        </div>
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  // ─── FEEDBACK ────────────────────────────────────────────────────────────────
  if (phase === "feedback") return (
    <div style={S.app}>
      <div style={S.grid} />
      <div style={S.glow("#ec4899", "50%", "30%", "500px")} />
      <nav style={S.nav}>
        <div style={S.logo}><span style={{ color: "#6366f1" }}>Path</span>Pickr</div>
        <button style={S.ghostBtn} onClick={() => setPhase("results")}>← Back</button>
      </nav>

      <div style={{ ...S.wrap, paddingTop: 60 }}>
        <div style={{ maxWidth: 520, margin: "0 auto" }}>
          <div style={{ ...S.pill("#ec4899"), marginBottom: 16 }}>Adaptive Feedback Agent</div>
          <h2 style={{ ...S.h2, marginBottom: 8 }}>Refine Your Path</h2>
          <p style={{ ...S.muted, marginBottom: 28 }}>
            Tell the AI what you don't like or want changed. It will recalculate your top recommendation.
          </p>

          <div style={S.card}>
            <div style={{ fontSize: 11, color: "#ec4899", fontWeight: 700, letterSpacing: 1, marginBottom: 16 }}>
              CURRENT TOP PATH: {paths[0]?.career || "—"}
            </div>

            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 6 }}>Try prompts like:</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {[
                  "I don't like coding",
                  "I prefer creative work",
                  "I want higher salary",
                  "I prefer outdoor work",
                  "I want to help people",
                ].map(s => (
                  <button key={s} style={{ ...S.ghostBtn, fontSize: 12 }}
                    onClick={() => setFeedbackMsg(s)}>{s}</button>
                ))}
              </div>
            </div>

            <textarea
              ref={feedbackRef}
              value={feedbackMsg}
              onChange={e => setFeedbackMsg(e.target.value)}
              placeholder="e.g. I don't like programming, I prefer working with people…"
              style={{
                width: "100%", background: "#070d1a", border: "1px solid #1e293b",
                borderRadius: 10, color: "#e2e8f0", padding: 14, fontSize: 14,
                resize: "vertical", minHeight: 100, boxSizing: "border-box", outline: "none",
              }}
            />

            <button style={{ ...S.btn("#ec4899", true), marginTop: 14 }}
              onClick={submitFeedback} disabled={loading || !feedbackMsg.trim()}>
              {loading ? "Recalculating…" : "Recalculate My Path →"}
            </button>
          </div>
        </div>
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  // ─── WHAT-IF ─────────────────────────────────────────────────────────────────
  if (phase === "whatif") return (
    <div style={S.app}>
      <div style={S.grid} />
      <div style={S.glow("#f59e0b", "50%", "20%", "400px")} />
      <nav style={S.nav}>
        <div style={S.logo}><span style={{ color: "#6366f1" }}>Path</span>Pickr</div>
        <button style={S.ghostBtn} onClick={() => setPhase("results")}>← Back</button>
      </nav>

      <div style={{ ...S.wrap, paddingTop: 60, paddingBottom: 60 }}>
        <div style={{ ...S.pill("#f59e0b"), marginBottom: 16 }}>⚡ What-If Simulation Agent</div>
        <h2 style={{ ...S.h2, marginBottom: 8 }}>Compare Two Careers</h2>
        <p style={{ ...S.muted, marginBottom: 32 }}>See salary, difficulty, growth, pros & cons side-by-side for any two careers</p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
          {[
            { label: "Career A", val: whatIfA, set: setWhatIfA, color: "#6366f1" },
            { label: "Career B", val: whatIfB, set: setWhatIfB, color: "#0ea5e9" },
          ].map(({ label, val, set, color }) => (
            <div key={label}>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 6 }}>{label}</div>
              <input
                value={val}
                onChange={e => set(e.target.value)}
                placeholder="e.g. Software Developer"
                style={{
                  width: "100%", background: "#070d1a", border: `1px solid ${color}44`,
                  borderRadius: 10, color: "#e2e8f0", padding: "12px 14px",
                  fontSize: 14, boxSizing: "border-box", outline: "none",
                }}
              />
            </div>
          ))}
        </div>

        {/* Quick suggestions */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 20 }}>
          {paths.slice(0, 3).map(p => (
            <button key={p.career} style={{ ...S.ghostBtn, fontSize: 12 }}
              onClick={() => { if (!whatIfA) setWhatIfA(p.career); else setWhatIfB(p.career); }}>
              + {p.career}
            </button>
          ))}
        </div>

        <button style={S.btn("#f59e0b")} onClick={runWhatIf} disabled={loading || !whatIfA || !whatIfB}>
          {loading ? "Simulating…" : "Run Simulation →"}
        </button>

        {/* Results */}
        {whatIfResult && (
          <div style={{ marginTop: 40 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
              {[
                { key: "career_a", label: whatIfA, color: "#6366f1" },
                { key: "career_b", label: whatIfB, color: "#0ea5e9" },
              ].map(({ key, label, color }) => {
                const d = whatIfResult[key] || {};
                return (
                  <div key={key} style={{ ...S.card, borderColor: color + "33" }}>
                    <div style={{ fontWeight: 800, color, fontSize: 16, marginBottom: 16 }}>{label}</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {[
                        ["Time to Employment", d.time_to_employment],
                        ["Difficulty", d.difficulty],
                        ["Avg Salary", d.avg_salary],
                        ["Growth", d.growth_outlook],
                      ].map(([k, v]) => v && (
                        <div key={k}>
                          <div style={{ fontSize: 11, color: "#475569", fontWeight: 700 }}>{k}</div>
                          <div style={{ fontSize: 13, color: "#94a3b8" }}>{v}</div>
                        </div>
                      ))}
                      {d.pros && (
                        <div>
                          <div style={{ fontSize: 11, color: "#22c55e", fontWeight: 700, marginBottom: 4 }}>Pros</div>
                          {d.pros.map(p => <div key={p} style={{ fontSize: 12, color: "#64748b" }}>✓ {p}</div>)}
                        </div>
                      )}
                      {d.cons && (
                        <div>
                          <div style={{ fontSize: 11, color: "#ef4444", fontWeight: 700, marginBottom: 4 }}>Cons</div>
                          {d.cons.map(c => <div key={c} style={{ fontSize: 12, color: "#64748b" }}>✗ {c}</div>)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  return null;
}
