/*
 * syllabus.js — GATE 2027 CS/IT syllabus (IIT Madras).
 *
 * WHAT IS OFFICIAL AND WHAT IS NOT
 *  - `official`            : the section text, copied as printed in the syllabus.
 *  - chapter `name`        : MY grouping, created only to organise the checklist.
 *  - topic strings         : the official wording split into single items (one tick per
 *                            item), e.g. "Propositional and first order logic" becomes
 *                            "Propositional logic" + "First order logic".
 * IDs are generated from position (s1-c2-t3), so DO NOT reorder items after
 * you start tracking, or saved progress will point at the wrong topics.
 */
const SYLLABUS_RAW = [
  {
    name: "Engineering Mathematics",
    official: "Discrete Mathematics: Propositional and first order logic. Sets, relations, functions, partial orders and lattices. Monoids, Groups. Graphs: connectivity, matching, colouring. Combinatorics: counting, recurrence relations, generating functions. Linear Algebra: Matrices, determinants, system of linear equations, eigenvalues and eigenvectors, LU decomposition. Calculus: Limits, continuity and differentiability, Maxima and minima, Mean value theorem, Integration. Probability and Statistics: Random variables, Uniform, normal, exponential, Poisson and binomial distributions. Mean, median, mode and standard deviation. Conditional probability and Bayes theorem.",
    chapters: [
      { name: "Discrete Mathematics", topics: [
        "Propositional logic", "First order logic", "Sets", "Relations", "Functions", "Partial orders", "Lattices",
        "Monoids", "Groups", "Graphs: connectivity", "Graphs: matching", "Graphs: colouring",
        "Combinatorics: counting", "Combinatorics: recurrence relations", "Combinatorics: generating functions" ] },
      { name: "Linear Algebra", topics: [
        "Matrices", "Determinants", "System of linear equations", "Eigenvalues and eigenvectors", "LU decomposition" ] },
      { name: "Calculus", topics: [
        "Limits", "Continuity", "Differentiability", "Maxima and minima", "Mean value theorem", "Integration" ] },
      { name: "Probability and Statistics", topics: [
        "Random variables", "Uniform distribution", "Normal distribution", "Exponential distribution", "Poisson distribution",
        "Binomial distribution", "Mean", "Median", "Mode", "Standard deviation", "Conditional probability", "Bayes theorem" ] }
    ]
  },
  {
    name: "Digital Logic",
    official: "Boolean algebra and minimization – algebraic technique, Karnaugh map, tabular method. Design of combinational and sequential circuits. Number representation and arithmetic (fixed and floating point).",
    chapters: [
      { name: "Boolean Algebra and Minimization", topics: [
        "Boolean algebra", "Minimization: algebraic technique", "Minimization: Karnaugh map", "Minimization: tabular method" ] },
      { name: "Circuit Design", topics: [ "Design of combinational circuits", "Design of sequential circuits" ] },
      { name: "Number Representation", topics: [
        "Number representation and arithmetic: fixed point", "Number representation and arithmetic: floating point" ] }
    ]
  },
  {
    name: "Computer Organization and Architecture",
    official: "Instruction set and addressing modes. Design of arithmetic and logic unit (ALU). Design of control unit – hardwired and microprogrammed. Memory interfacing and hierarchy: performance, cache memory mapping. I/O interface (interrupt and DMA). Instruction pipelining, pipeline hazards.",
    chapters: [
      { name: "Instruction Set and ALU", topics: [ "Instruction set", "Addressing modes", "Design of arithmetic and logic unit (ALU)" ] },
      { name: "Control Unit", topics: [ "Design of control unit: hardwired", "Design of control unit: microprogrammed" ] },
      { name: "Memory and I/O", topics: [
        "Memory interfacing", "Memory hierarchy: performance", "Memory hierarchy: cache memory mapping", "I/O interface: interrupt", "I/O interface: DMA" ] },
      { name: "Pipelining", topics: [ "Instruction pipelining", "Pipeline hazards" ] }
    ]
  },
  {
    name: "Programming and Data Structures",
    official: "Programming in C. Recursion. Arrays, stacks, queues, linked lists, trees, binary search trees, binary heaps, graphs.",
    chapters: [
      { name: "Programming in C", topics: [ "Programming in C", "Recursion" ] },
      { name: "Data Structures", topics: [
        "Arrays", "Stacks", "Queues", "Linked lists", "Trees", "Binary search trees", "Binary heaps", "Graphs" ] }
    ]
  },
  {
    name: "Algorithms",
    official: "Searching, sorting, hashing. Asymptotic worst case time and space complexity. Algorithm design techniques: greedy, dynamic programming and divide-and-conquer. Graph traversals, minimum spanning trees, shortest paths.",
    chapters: [
      { name: "Basics", topics: [
        "Searching", "Sorting", "Hashing", "Asymptotic worst case time complexity", "Asymptotic worst case space complexity" ] },
      { name: "Design Techniques", topics: [
        "Algorithm design techniques: greedy", "Algorithm design techniques: dynamic programming", "Algorithm design techniques: divide-and-conquer" ] },
      { name: "Graph Algorithms", topics: [ "Graph traversals", "Minimum spanning trees", "Shortest paths" ] }
    ]
  },
  {
    name: "Theory of Computation",
    official: "Regular expressions and finite automata. Context-free grammars and push-down automata. Regular and context-free languages, pumping lemma. Turing machines and undecidability.",
    chapters: [
      { name: "Automata and Grammars", topics: [
        "Regular expressions", "Finite automata", "Context-free grammars", "Push-down automata" ] },
      { name: "Languages and Pumping Lemma", topics: [ "Regular languages", "Context-free languages", "Pumping lemma" ] },
      { name: "Turing Machines", topics: [ "Turing machines", "Undecidability" ] }
    ]
  },
  {
    name: "Compiler Design",
    official: "Lexical analysis, parsing, syntax-directed translation. Runtime environments. Intermediate code generation. Local optimisation, Data flow analyses: constant propagation, liveness analysis, common sub expression elimination.",
    chapters: [
      { name: "Front End", topics: [ "Lexical analysis", "Parsing", "Syntax-directed translation" ] },
      { name: "Runtime and Code Generation", topics: [ "Runtime environments", "Intermediate code generation" ] },
      { name: "Optimization", topics: [
        "Local optimisation", "Data flow analyses: constant propagation", "Data flow analyses: liveness analysis",
        "Data flow analyses: common sub expression elimination" ] }
    ]
  },
  {
    name: "Operating System",
    official: "System calls, processes, threads, inter-process communication, concurrency and synchronization. Deadlock. CPU and I/O scheduling. Memory management and virtual memory. File systems.",
    chapters: [
      { name: "Processes and Concurrency", topics: [
        "System calls", "Processes", "Threads", "Inter-process communication", "Concurrency and synchronization", "Deadlock" ] },
      { name: "Scheduling", topics: [ "CPU scheduling", "I/O scheduling" ] },
      { name: "Memory and Files", topics: [ "Memory management", "Virtual memory", "File systems" ] }
    ]
  },
  {
    name: "Databases",
    official: "ER-model. Relational model: relational algebra, tuple calculus, SQL. Integrity constraints, normal forms. File organization, indexing (e.g., B and B+ trees). Transactions and concurrency control.",
    chapters: [
      { name: "Modelling and Query", topics: [
        "ER-model", "Relational model: relational algebra", "Relational model: tuple calculus", "Relational model: SQL",
        "Integrity constraints", "Normal forms" ] },
      { name: "Storage", topics: [ "File organization", "Indexing (e.g., B and B+ trees)" ] },
      { name: "Transactions", topics: [ "Transactions", "Concurrency control" ] }
    ]
  },
  {
    name: "Computer Networks",
    official: "Principles of Layering; Basics of switching (circuit, packet and virtual circuit) and performance metrics; Data link layer: error detection, Medium Access Control, Ethernet; Distance vector and link state routing; IPv4 - Fragmentation, CIDR Notation, Network Address Translation; TCP- flow control and congestion control, socket API; DNS and HTTP.",
    chapters: [
      { name: "Fundamentals", topics: [
        "Principles of Layering", "Basics of switching: circuit", "Basics of switching: packet", "Basics of switching: virtual circuit", "Performance metrics" ] },
      { name: "Data Link Layer", topics: [ "Error detection", "Medium Access Control", "Ethernet" ] },
      { name: "Network Layer", topics: [
        "Distance vector routing", "Link state routing", "IPv4 - Fragmentation", "IPv4 - CIDR Notation", "IPv4 - Network Address Translation" ] },
      { name: "Transport and Application Layer", topics: [
        "TCP - flow control", "TCP - congestion control", "Socket API", "DNS", "HTTP" ] }
    ]
  }
];

/* Build the final structure with stable IDs, plus lookup helpers. */
const Syllabus = (() => {
  const subjects = SYLLABUS_RAW.map((s, si) => {
    const sid = `s${si + 1}`;
    return {
      id: sid, number: si + 1, name: s.name, official: s.official,
      chapters: s.chapters.map((c, ci) => {
        const cid = `${sid}-c${ci + 1}`;
        return {
          id: cid, subjectId: sid, name: c.name,
          topics: c.topics.map((t, ti) => ({ id: `${cid}-t${ti + 1}`, chapterId: cid, subjectId: sid, name: t }))
        };
      })
    };
  });

  const chapters = subjects.flatMap(s => s.chapters);
  const topics = chapters.flatMap(c => c.topics);
  const byId = (list, id) => list.find(x => x.id === id) || null;

  return {
    subjects, chapters, topics,
    subject: id => byId(subjects, id),
    chapter: id => byId(chapters, id),
    topic: id => byId(topics, id)
  };
})();
