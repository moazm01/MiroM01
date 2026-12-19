export const BUILTIN_BLUEPRINTS = [
  {
    id: "bp_student_cornell",
    name: "Cornell Notes & Concept Map",
    persona: "student",
    category: "Study System",
    description: "Structured lecture synthesis with cues, summary doc, and concept mind map.",
    dslContent: `@layout flowchart
frame f_lecture "1. Lecture Core & Equations" [blue, order:1] {
  doc d_notes "Cornell Notes" [white] {
    ## Cues & Questions
    - What problem does this solve?
    - What are the boundary conditions?

    ## Core Derivation
    $$T(n) = aT(n/b) + f(n)$$

    ## Summary (In 2 Sentences)
    Write the core takeaway after class.
  }
  note n_recall "Active Recall Prompts\\n- Explain without notes\\n- Solve 2 edge cases" [yellow, #exam]
}
frame f_map "2. Concept Map" [purple, order:2] {
  mindmap mm_root "Topic Overview" [purple] {
    - mm_a "Definitions" [blue]
      - mm_a1 "Key Theorems"
    - mm_b "Examples" [green]
      - mm_b1 "Common Pitfalls"
  }
}`,
  },
  {
    id: "bp_student_algo",
    name: "Algorithm & OS Proof Sheet",
    persona: "student",
    category: "CS Coursework",
    description: "Invariant proof doc, complexity table, and state transition diagram.",
    dslContent: `@layout flowchart
frame f_proof "Algorithm Analysis & Proof" [indigo, order:1] {
  doc d_proof "Loop Invariant & Complexity" [white] {
    ## Correctness Proof
    - **Initialization:** Holds before iteration 0.
    - **Maintenance:** Preserved across step $k \\to k+1$.
    - **Termination:** Yields optimal bound $O(n \\log n)$.
  }
  table tbl_cmp "Complexity Comparison" [view:table] {
    | Approach | Time | Space | Notes |
    | --- | --- | --- | --- |
    | Brute Force | O(n^2) | O(1) | Baseline |
    | Optimal | O(n log n) | O(n) | Divide & conquer |
  }
}`,
  },
  {
    id: "bp_scholar_lit",
    name: "Literature Review Matrix",
    persona: "scholar",
    category: "Research",
    description: "Compare papers in a sortable table alongside synthesis notes and open questions.",
    dslContent: `@layout flowchart
frame f_matrix "Literature Matrix" [blue, order:1] {
  table tbl_papers "Paper Comparison" [view:table, group:status] {
    | Paper | Status (select: To Read, Annotated, Cited) | Method | Key Finding |
    | --- | --- | --- | --- |
    | Vaswani et al. (2017) | Cited | Self-Attention | Parallel sequence modeling |
    | Gu & Dao (2023) | Annotated | Selective SSM | Linear-time scaling |
  }
  doc d_gap "Research Gap & Hypothesis" [white] {
    ## Open Gap
    Where do existing baselines fail under memory constraints?

    ## Working Hypothesis
    State falsifiable claim here.
  }
}`,
  },
  {
    id: "bp_scholar_zettel",
    name: "Zettelkasten Synthesis Graph",
    persona: "scholar",
    category: "Knowledge Graph",
    description: "Atomic claims connected by supports/contradicts edges into a synthesis doc.",
    dslContent: `@layout flowchart
frame f_zettel "Atomic Claims & Synthesis" [green, order:1] {
  note c1 "Claim A: Primary observation" [yellow, #source1]
  note c2 "Claim B: Supporting empirical evidence" [green, #evidence]
  note c3 "Claim C: Counter-example / boundary" [pink, #critique]
  doc d_syn "Synthesis Note" [white] {
    ## Synthesis
    Integrating Claim A and B while bounding by Claim C.
  }
  c1 -> d_syn "grounds"
  c2 -> d_syn "supports" [curved]
  c3 -> d_syn "constrains" [curved]
}`,
  },
  {
    id: "bp_ent_lean",
    name: "Lean Canvas & Unit Economics",
    persona: "entrepreneur",
    category: "Strategy",
    description: "1-page venture validation canvas paired with CAC/LTV unit economics table.",
    dslContent: `@layout grid
frame f_lean "Lean Venture Canvas" [orange, order:1] {
  note p1 "1. Problem\\n- Top 3 painful jobs\\n- Current workaround" [red, #problem]
  note p2 "2. Solution & UVP\\n- Single clear outcome\\n- 10x wedge" [blue, #uvp]
  note p3 "3. Channels & Segments\\n- Early adopters\\n- Distribution loop" [green, #gtm]
  note p4 "4. Unfair Advantage\\n- Proprietary data / speed" [purple, #moat]
  table tbl_econ "Unit Economics" [view:table] {
    | Metric | Current | Target | Status (select: Healthy, Watch, Fix) |
    | --- | --- | --- | --- |
    | LTV : CAC | 3.2x | > 4.0x | Healthy |
    | Payback (mo) | 4 | < 3 | Watch |
  }
}`,
  },
  {
    id: "bp_ent_roadmap",
    name: "Product Roadmap (Kanban + Timeline)",
    persona: "entrepreneur",
    category: "Execution",
    description: "Single-source roadmap grid ready to toggle between Table, Kanban, and Timeline.",
    dslContent: `@layout grid
frame f_road "Product Execution Hub" [blue, order:1] {
  table tbl_road "Q1 Launch Roadmap" [view:kanban, group:status, date:target_date] {
    | Initiative | Status (select: Backlog, Building, Shipped) | Priority (priority) | Target Date (date) |
    | --- | --- | --- | --- |
    | Core MVP | Shipped | High | 2026-12-10 |
    | User Onboarding | Building | High | 2026-12-18 |
    | Pricing Experiment | Backlog | Medium | 2026-12-28 |
  }
}`,
  },
  {
    id: "bp_leader_first_principles",
    name: "First-Principles Decision Tree",
    persona: "leader",
    category: "Strategic Thinking",
    description: "Decompose high-stakes decisions from fundamental axioms to reversible vs irreversible bets.",
    dslContent: `@layout flowchart
frame f_fp "First-Principles Decision" [purple, order:1] {
  shape s_q diamond "Is this a 1-way or 2-way door?" [yellow]
  shape s_axiom roundedRect "Core Constraints & Truths" [blue]
  shape s_bet1 roundedRect "Option A: Fast Reversible Experiment" [green]
  shape s_bet2 roundedRect "Option B: Deep Commitment" [orange]
  s_axiom -> s_q "frames"
  s_q -> s_bet1 "2-way door"
  s_q -> s_bet2 "1-way door (gather data)" [curved]
}`,
  },
  {
    id: "bp_leader_premortem",
    name: "Pre-Mortem & Risk Matrix",
    persona: "leader",
    category: "Risk & Alignment",
    description: "Imagine the project failed 6 months from now — map failure modes and mitigations.",
    dslContent: `@layout grid
frame f_pre "Pre-Mortem Workshop" [red, order:1] {
  note r1 "Failure Mode 1: Scope creep delays core value" [red, #high-risk]
  note r2 "Failure Mode 2: Weak distribution channel" [orange, #gtm]
  note m1 "Mitigation: Weekly vertical slice demos" [green, #control]
  table tbl_risk "Risk Register" [view:table] {
    | Risk | Impact (priority) | Owner | Mitigation |
    | --- | --- | --- | --- |
    | Latency regression | High | Eng | Automated benchmarks |
    | Unclear positioning | Medium | Growth | 5 user interviews/wk |
  }
}`,
  },
  {
    id: "bp_leader_okr",
    name: "Quarterly OKR Presentation Deck",
    persona: "leader",
    category: "Presentations",
    description: "3-frame slide deck ready for F5 Presentation Mode and multi-page PDF export.",
    dslContent: `@layout grid
frame slide_1 "1. North Star & Context" [blue, order:1] {
  doc d_ns "Why This Quarter Matters" [white] {
    ## Strategic Focus
    Deliver compounding value with zero unnecessary complexity.
  }
}
frame slide_2 "2. Objectives & Key Results" [green, order:2] {
  table tbl_okr "Q1 OKRs" [view:table] {
    | Objective | Key Result | Target | Status (select: On Track, At Risk, Done) |
    | --- | --- | --- | --- |
    | Ship v2 Studio | Weekly active workflows | 100% | On Track |
  }
}
frame slide_3 "3. Key Bets & Asks" [purple, order:3] {
  note n_ask "Top 3 Decisions Needed Today" [yellow]
}`,
  },
  {
    id: "bp_creator_pipeline",
    name: "Content Script, Hook Matrix & Pipeline",
    persona: "creator",
    category: "Content Studio",
    description: "Brainstorm hooks, draft the script in Markdown, and manage publishing in Kanban.",
    dslContent: `@layout flowchart
frame f_script "1. Hooks & Narrative Arc" [pink, order:1] {
  note h1 "Hook 1 (Contrarian): Everyone wastes hours here..." [yellow, #hook]
  note h2 "Hook 2 (Result-first): How I cut token burn by 85%" [green, #hook]
  doc d_script "Video / Essay Script" [white] {
    ## 00:00 — Cold Open
    Show the problem in 10 seconds.

    ## 00:30 — Core Mechanism
    Walk through the 3 steps clearly.

    ## 03:00 — Call to Action
    Link to the open-source repo.
  }
  h1 -> d_script "opens"
  h2 -> d_script "alt open" [curved]
}
frame f_pipe "2. Publishing Pipeline" [blue, order:2] {
  table tbl_pub "Content Calendar" [view:kanban, group:stage, date:publish_date] {
    | Title | Stage (select: Idea, Scripting, Filming, Published) | Publish Date (date) |
    | --- | --- | --- |
    | Local-First AI Studio | Scripting | 2026-12-16 |
    | First-Principles Thinking | Idea | 2026-12-23 |
  }
}`,
  },
];
