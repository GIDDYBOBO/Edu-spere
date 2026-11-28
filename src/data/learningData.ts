import { LearningCourse, PracticeQuiz, RewardCatalogItem } from '../types';

export const LEARNING_COURSES: LearningCourse[] = [
  {
    id: 'course-jamb-mastery',
    title: 'JAMB UTME Mastery & Admission Strategy',
    track: 'UTME & Secondary',
    level: 'SSCE / UTME Candidates',
    estimatedHours: '2.5 Hours',
    rewardEdu: 60,
    passScorePercent: 70,
    instructorOrBody: 'EduSphere Academic Curriculum Desk',
    description:
      'Master JAMB CAPS aggregate calculations, subject combination checks via IBASS, and high-yield Use of English comprehension strategies.',
    lessons: [
      {
        id: 'jamb-l1',
        title: 'Understanding JAMB Cut-Off Benchmarks & CAPS',
        durationMinutes: 20,
        summary:
          'Learn how national JAMB minimum benchmarks interact with institutional Post-UTME screening and O-Level point weighting.',
        contentParagraphs: [
          'The Joint Admissions and Matriculation Board (JAMB) sets national baseline eligibility marks annually (150+ for Degree-awarding Universities and Colleges of Nursing Sciences, and 100+ for Polytechnics, Monotechnics, and Colleges of Education). Individual institutions can raise their internal departmental benchmarks depending on applicant competition.',
          'Admission is processed exclusively through the Central Admissions Processing System (CAPS). Candidates must ensure their WAEC, NECO, or NABTEB O-Level results are uploaded to their JAMB profile and monitor Marketplace/Transfer Approval prompts regularly.',
        ],
        keyTakeaways: [
          '150+ is the national minimum benchmark for Universities & Nursing Sciences; 100+ for Polytechnics & COEs.',
          'Always verify O-Level subject uploads on the JAMB e-Facility portal before Post-UTME closes.',
          'Competitive programmes like Medicine, Law, and Computer Science often screen at 220–280+.',
        ],
      },
      {
        id: 'jamb-l2',
        title: 'Subject Combinations & O-Level Credit Alignment',
        durationMinutes: 25,
        summary:
          'Avoid disqualification caused by wrong UTME subjects across Engineering, Medical Sciences, Law, and Computing.',
        contentParagraphs: [
          'One of the highest causes of forfeited UTME offers in Nigeria is mismatched subject combinations. Every candidate sits Use of English plus three course-specific subjects aligned with the JAMB IBASS brochure.',
          'For example, B.Eng. and Computer Science programmes strictly require Use of English, Mathematics, Physics, and Chemistry (or Biology/Economics only where explicitly allowed by a specific university). Law requires Literature-in-English alongside English and two Arts/Social Science subjects.',
        ],
        keyTakeaways: [
          'Use of English is compulsory for all UTME candidates.',
          'Cross-check special university waivers in the JAMB IBASS brochure before registering.',
          'Five O-Level credits including English and Mathematics (in at most 2 sittings) remain standard.',
        ],
      },
      {
        id: 'jamb-l3',
        title: 'UTME Comprehension, Lexis & Time Management',
        durationMinutes: 25,
        summary:
          'Structured pacing techniques for completing 180 CBT questions in 120 minutes with high accuracy.',
        contentParagraphs: [
          'In the 120-minute CBT exam, candidates answer 60 Use of English questions and 40 questions in each of the three remaining subjects. Spending roughly 30 seconds per quantitative item leaves buffer time for multi-paragraph comprehension passages.',
          'For Lexis and Structure items, read the full sentence frame before testing collocations, concord rules (subject-verb agreement), and idiomatic expressions.',
        ],
        keyTakeaways: [
          'Pace 60 English questions within 35 minutes to protect calculation time for Physics/Math.',
          'Eliminate distractor options that violate subject-verb concord or tense consistency.',
        ],
      },
    ],
    quiz: [
      {
        id: 'jq1',
        prompt: 'What is the official national JAMB minimum UTME eligibility mark for Nigerian Universities and Colleges of Nursing Sciences?',
        options: ['100', '120', '150', '180'],
        correctIndex: 2,
        explanation: 'The national JAMB minimum eligibility benchmark for Universities and Colleges of Nursing Sciences is 150, while Polytechnics and COEs start at 100.',
      },
      {
        id: 'jq2',
        prompt: 'Which portal processes and formalizes official Nigerian tertiary admission offers?',
        options: ['NUC Accreditation Portal', 'JAMB CAPS', 'TETFund Desk', 'NYSC Mobilisation Portal'],
        correctIndex: 1,
        explanation: 'All statutory Nigerian tertiary admissions are processed through JAMB Central Admissions Processing System (CAPS).',
      },
      {
        id: 'jq3',
        prompt: 'Which subject is strictly mandatory for every UTME candidate regardless of chosen faculty?',
        options: ['Mathematics', 'Civic Education', 'Use of English', 'Economics'],
        correctIndex: 2,
        explanation: 'Use of English is compulsory for all candidates sitting the UTME.',
      },
      {
        id: 'jq4',
        prompt: 'How many total questions does a candidate answer in a standard 4-subject UTME sitting?',
        options: ['160 questions', '180 questions', '200 questions', '150 questions'],
        correctIndex: 1,
        explanation: 'A standard UTME sitting comprises 60 Use of English questions plus 40 questions each in 3 other subjects (180 total).',
      },
      {
        id: 'jq5',
        prompt: 'What should a candidate do immediately after sitting WAEC/NECO as an awaiting-result applicant?',
        options: [
          'Wait until matriculation day',
          'Upload the O-Level result onto their JAMB e-Facility profile',
          'Submit only a testimonial to NYSC',
          'Change date of birth on CAPS',
        ],
        correctIndex: 1,
        explanation: 'CAPS cannot process admission offers until verified O-Level credits are uploaded to the candidate’s JAMB profile.',
      },
    ],
  },
  {
    id: 'course-nuc-ccmas-data',
    title: 'NUC CCMAS Quantitative & Data Literacy Foundations',
    track: 'Undergraduate GST',
    level: '100–200 Level Undergraduates',
    estimatedHours: '3 Hours',
    rewardEdu: 75,
    passScorePercent: 70,
    instructorOrBody: 'EduSphere Tertiary Curriculum Panel',
    description:
      'Essential statistical reasoning, GPA/CGPA computation on the Nigerian 5.0 scale, and empirical data interpretation aligned with NUC CCMAS.',
    lessons: [
      {
        id: 'ccmas-l1',
        title: 'Mastering the Nigerian 5.0 Grade Point Average System',
        durationMinutes: 20,
        summary:
          'Compute weighted Credit Units, Grade Points (A=5 to F=0), and cumulative standing across semesters.',
        contentParagraphs: [
          'Most Nigerian universities under the NUC Core Curriculum and Minimum Academic Standards (CCMAS) grade courses on a 5-point scale: A (70–100%) = 5, B (60–69%) = 4, C (50–59%) = 3, D (45–49%) = 2, E (40–44%) = 1, and F (0–39%) = 0 (note that some institutions set pass at D=45% with no E grade).',
          'Your GPA equals Total Weighted Grade Points divided by Total Credit Units Registered (TCUR). Missing a 4-unit core course weighs twice as heavily on your CGPA as a 2-unit elective.',
        ],
        keyTakeaways: [
          'First Class Honours typically requires a CGPA of 4.50 – 5.00 on the 5.0 scale.',
          'Weighted Points = Course Credit Unit × Grade Point Earned.',
        ],
      },
      {
        id: 'ccmas-l2',
        title: 'Descriptive Statistics: Mean, Median & Variance',
        durationMinutes: 25,
        summary:
          'Choose the right summary metric when analysing skewed tuition, income, or test score datasets.',
        contentParagraphs: [
          'While the arithmetic mean sums every observation divided by count, extreme outliers—such as one ultra-high private fee or top test score—pull the mean upward. In skewed distributions, the median gives a far truer picture of the typical observation.',
          'Standard deviation measures how tightly values cluster around the mean, helping researchers compare consistency across two cohorts with identical averages.',
        ],
        keyTakeaways: [
          'Use median instead of mean when datasets have strong outliers or heavy skew.',
          'Lower standard deviation indicates higher consistency around the mean.',
        ],
      },
      {
        id: 'ccmas-l3',
        title: 'Source Evaluation & Evidence-Based Academic Writing',
        durationMinutes: 20,
        summary:
          'Distinguish primary regulatory datasets from secondary commentary and cite sources ethically.',
        contentParagraphs: [
          'Under CCMAS General Studies, undergraduates learn to cite statutory primary bodies (NUC, NBTE, NBS, CBN) rather than unverified social media claims. Always record publication year, authoring body, and URL retrieval date.',
        ],
        keyTakeaways: [
          'Primary empirical data always outranks unverified secondary summaries.',
          'Accurate citation prevents plagiarism penalties during SIWES and final-year projects.',
        ],
      },
    ],
    quiz: [
      {
        id: 'cq1',
        prompt: 'On the standard Nigerian 5.0 university grading scale, what CGPA threshold earns First Class Honours?',
        options: ['3.50 – 4.49', '4.00 – 4.49', '4.50 – 5.00', '4.80 – 5.00'],
        correctIndex: 2,
        explanation: 'On the 5.00 NUC scale, First Class Honours spans 4.50 to 5.00.',
      },
      {
        id: 'cq2',
        prompt: 'If a student scores A (5 pts) in a 3-unit course and C (3 pts) in a 2-unit course, what is their GPA?',
        options: ['4.00', '4.20', '4.50', '3.80'],
        correctIndex: 1,
        explanation: '(3×5 + 2×3) / (3 + 2) = (15 + 6) / 5 = 21 / 5 = 4.20.',
      },
      {
        id: 'cq3',
        prompt: 'Which measure of central tendency is least distorted by extreme high or low outliers?',
        options: ['Arithmetic Mean', 'Median', 'Range', 'Variance'],
        correctIndex: 1,
        explanation: 'The median depends on the middle rank order and is robust against extreme outliers.',
      },
      {
        id: 'cq4',
        prompt: 'What does NUC CCMAS stand for?',
        options: [
          'Core Curriculum and Minimum Academic Standards',
          'Central Campus Monitoring and Assessment System',
          'Collegiate Council for Merit and Admission Standards',
          'Certified Curriculum and Matriculation Statute',
        ],
        correctIndex: 0,
        explanation: 'CCMAS stands for Core Curriculum and Minimum Academic Standards issued by the NUC.',
      },
      {
        id: 'cq5',
        prompt: 'Which action demonstrates sound academic data integrity?',
        options: [
          'Copying unverified forum numbers without checking origin',
          'Rounding up sample sizes artificially',
          'Citing primary statutory bodies like NBS or NUC with publication year',
          'Omitting outliers silently without reporting methodology',
        ],
        correctIndex: 2,
        explanation: 'Citing primary statutory bodies with dates ensures traceable, reproducible academic work.',
      },
    ],
  },
  {
    id: 'course-ng-tech-swe',
    title: 'Software Engineering & Problem Solving Readiness',
    track: 'Tech & Engineering',
    level: 'Polytechnic & University Computing',
    estimatedHours: '3.5 Hours',
    rewardEdu: 100,
    passScorePercent: 70,
    instructorOrBody: 'EduSphere Engineering Guild',
    description:
      'Master algorithmic complexity, clean API architecture, TypeScript data modeling, and technical interview readiness for Nigerian & global tech roles.',
    lessons: [
      {
        id: 'swe-l1',
        title: 'Time & Space Complexity (Big-O) in Practice',
        durationMinutes: 25,
        summary:
          'Reason about O(1), O(log n), O(n), and O(n²) loops when scaling applications from 50 to 500,000 users.',
        contentParagraphs: [
          'When looking up a school ID inside a 1,000-entry array using `.find()`, worst-case lookups take O(n) steps. Indexing by ID into a JavaScript `Map` or hash object reduces repeated lookups inside loops from O(n²) down to O(n).',
          'Binary search operates in O(log n) time on sorted collections, enabling near-instant range lookups even across millions of records.',
        ],
        keyTakeaways: [
          'Use Hash Maps / Sets for O(1) average membership checks.',
          'Avoid nested array `.find()` calls inside `.map()` on large datasets.',
        ],
      },
      {
        id: 'swe-l2',
        title: 'Atomic Database Transactions & Financial Integrity',
        durationMinutes: 30,
        summary:
          'Why balances, inventory, and token transfers must execute inside atomic transactions.',
        contentParagraphs: [
          'Suppose a student awards a 50 EDU bounty to a peer. If debiting or marking the question awarded succeeds while crediting the peer fails halfway, state becomes corrupted. Atomic transactions ensure either all writes commit together or none commit at all.',
          'In addition, database rules must validate state transitions server-side rather than trusting client UI flags.',
        ],
        keyTakeaways: [
          'All multi-document reward transfers must use atomic transactions.',
          'Never trust client-side state alone for permissions or balance checks.',
        ],
      },
      {
        id: 'swe-l3',
        title: 'Building Accessible & Mobile-First Nigerian Web Apps',
        durationMinutes: 20,
        summary:
          'Design resilient interfaces that stay crisp on low-bandwidth connections and smaller Android viewports.',
        contentParagraphs: [
          'Over 75% of Nigerian students browse educational portals on mobile devices. Keeping payload sizes lean, providing clear loading/error states, and avoiding horizontal overflow ensures equal access across Lagos, Maiduguri, and rural campuses alike.',
        ],
        keyTakeaways: [
          'Design mobile-first with clear loading, retry, and empty states.',
          'Use semantic labels and high-contrast typography for readability.',
        ],
      },
    ],
    quiz: [
      {
        id: 'sq1',
        prompt: 'What is the worst-case time complexity of searching an unsorted array of length n by scanning element by element?',
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
        correctIndex: 2,
        explanation: 'A linear scan examines up to n elements, giving O(n) time complexity.',
      },
      {
        id: 'sq2',
        prompt: 'Which data structure provides O(1) average lookup time by unique key?',
        options: ['Linked List', 'Hash Map / Object Dictionary', 'Unsorted Stack', 'Binary Tree without balancing'],
        correctIndex: 1,
        explanation: 'Hash maps compute direct bucket indices from keys for O(1) average lookup.',
      },
      {
        id: 'sq3',
        prompt: 'Why should token transfers or balance updates use atomic database transactions?',
        options: [
          'To make CSS animations faster',
          'To guarantee all linked reads and writes succeed together or roll back cleanly',
          'To skip input validation',
          'To avoid using HTTPS',
        ],
        correctIndex: 1,
        explanation: 'Atomic transactions prevent partial updates and race conditions.',
      },
      {
        id: 'sq4',
        prompt: 'Where must role permissions and balance integrity ultimately be enforced?',
        options: [
          'Only by hiding buttons in React',
          'On the backend / database security rules',
          'Inside browser localStorage',
          'In HTML comments',
        ],
        correctIndex: 1,
        explanation: 'Frontend checks improve UX, while backend/security rules actually enforce access control.',
      },
      {
        id: 'sq5',
        prompt: 'What is the time complexity of binary search on a sorted list of n items?',
        options: ['O(n)', 'O(n log n)', 'O(log n)', 'O(1)'],
        correctIndex: 2,
        explanation: 'Binary search halves the search space each step, yielding O(log n).',
      },
    ],
  },
  {
    id: 'course-scholarship-writing',
    title: 'Winning Scholarship Essays & Research Proposals',
    track: 'Scholarships & Research',
    level: 'Secondary, Undergraduate & Postgraduate',
    estimatedHours: '2 Hours',
    rewardEdu: 80,
    passScorePercent: 70,
    instructorOrBody: 'EduSphere Fellowships Desk',
    description:
      'Craft compelling personal statements, align with Nigerian & global scholarship rubrics (NLNG, MTN, PTDF, Chevening, Commonwealth), and avoid common pitfalls.',
    lessons: [
      {
        id: 'sch-l1',
        title: 'Structuring the STAR-Impact Personal Statement',
        durationMinutes: 20,
        summary:
          'Move beyond generic life stories to concrete evidence of leadership, initiative, and measurable community impact.',
        contentParagraphs: [
          'Selection committees read thousands of essays starting with "Since I was a child...". Stand out immediately by opening with a specific problem you tackled, the actions you led, and the verifiable outcome achieved.',
          'Using the STAR framework (Situation, Task, Action, Result) anchors every claim in concrete evidence.',
        ],
        keyTakeaways: [
          'Replace vague adjectives ("passionate, hardworking") with measurable actions and outcomes.',
          'Connect your proposed degree directly to a real Nigerian or global development challenge.',
        ],
      },
      {
        id: 'sch-l2',
        title: 'Reference Letters & Documentation Readiness',
        durationMinutes: 20,
        summary:
          'Prepare transcripts, NYSC certificates, admission letters, and lecturer recommendation briefs well ahead of deadlines.',
        contentParagraphs: [
          'Many strong Nigerian applicants miss PTDF, NNPC/Total, or Chevening deadlines because referee letters arrive late. Give lecturers or supervisors a concise 1-page achievements brief at least 3 weeks before closing dates.',
        ],
        keyTakeaways: [
          'Request reference letters at least 3 weeks early with a crisp summary of your achievements.',
          'Keep clean PDF scans of transcripts, WAEC results, and local government/birth attestations ready.',
        ],
      },
    ],
    quiz: [
      {
        id: 'scq1',
        prompt: 'What does the "R" stand for in the STAR essay framework?',
        options: ['Reading', 'Result', 'Reference', 'Ranking'],
        correctIndex: 1,
        explanation: 'STAR stands for Situation, Task, Action, and Result—highlighting measurable impact.',
      },
      {
        id: 'scq2',
        prompt: 'How early should you brief academic referees before a scholarship deadline?',
        options: ['The night before', 'At least 3 weeks ahead', 'After submitting the form', 'Six hours before midnight'],
        correctIndex: 1,
        explanation: 'Giving referees at least 3 weeks ensures thoughtful, personalized letters submitted on time.',
      },
      {
        id: 'scq3',
        prompt: 'Which opening strengthens a scholarship personal statement most?',
        options: [
          '"Since my childhood I have always loved books."',
          'A concrete example of a challenge you addressed and its measurable outcome',
          'Listing all primary schools attended chronologically',
          'Repeating the dictionary definition of education',
        ],
        correctIndex: 1,
        explanation: 'Concrete evidence of problem-solving and impact immediately differentiates your application.',
      },
      {
        id: 'scq4',
        prompt: 'What document should always accompany your request to a lecturer for a recommendation letter?',
        options: [
          'A blank sheet of paper',
          'A concise 1-page summary of your projects, grades, and target scholarship',
          'Your bank BVN',
          'Only your phone number',
        ],
        correctIndex: 1,
        explanation: 'A concise achievement brief helps your referee write specific, persuasive praise.',
      },
      {
        id: 'scq5',
        prompt: 'Why is aligning your career goal with national or regional challenges valuable?',
        options: [
          'Committees fund applicants whose training creates clear long-term societal return',
          'It increases word count artificially',
          'It replaces transcript requirements',
          'It guarantees automatic visa exemption',
        ],
        correctIndex: 0,
        explanation: 'Funding bodies invest in scholars demonstrating clear future societal and professional impact.',
      },
    ],
  },
  {
    id: 'course-civic-digital-economy',
    title: 'Digital Citizenship & Civic Economy in Nigeria',
    track: 'Civic & Digital Economy',
    level: 'All Students & Educators',
    estimatedHours: '2 Hours',
    rewardEdu: 60,
    passScorePercent: 70,
    instructorOrBody: 'EduSphere Public Intelligence Initiative',
    description:
      'Navigate Nigeria’s Data Protection Act (NDPA), spot phishing/fake admission portals, and participate safely in digital learning & token economies.',
    lessons: [
      {
        id: 'civ-l1',
        title: 'Spotting Fake Admission & Scholarship Scams',
        durationMinutes: 20,
        summary:
          'Verify official .edu.ng / .gov.ng domains and statutory payment channels before transmitting personal data or fees.',
        contentParagraphs: [
          'Fraudulent websites frequently clone university logos during Post-UTME season. Always confirm the official institutional domain (.edu.ng or NUC-listed portal) and verify whether payments run through Remita (RRR) or official school bursary portals—never personal bank transfers.',
        ],
        keyTakeaways: [
          'Official Nigerian public institutions typically use .edu.ng / .gov.ng and Remita RRR channels.',
          'Never pay admission "processing fees" into personal individual accounts.',
        ],
      },
      {
        id: 'civ-l2',
        title: 'Privacy Rights Under the Nigeria Data Protection Act (NDPA)',
        durationMinutes: 20,
        summary:
          'Understand consent, data minimization, and why sensitive records require explicit user permission.',
        contentParagraphs: [
          'Under the NDPA, platforms must collect only necessary personal data, protect private identifiers such as phone numbers and addresses, and let users control public visibility preferences cleanly.',
        ],
        keyTakeaways: [
          'Share only necessary academic details publicly and safeguard private credentials.',
          'Consent should be explicit, informed, and revocable.',
        ],
      },
    ],
    quiz: [
      {
        id: 'cvq1',
        prompt: 'Which payment method is a major red flag when applying for Nigerian public university Post-UTME?',
        options: [
          'Official Remita Retrieval Reference (RRR) generated on the .edu.ng portal',
          'A request to transfer funds to a personal individual bank account via WhatsApp',
          'Checking invoice status inside the official school portal',
          'Verifying receipts through the bursary page',
        ],
        correctIndex: 1,
        explanation: 'Public institutions never collect statutory admission fees into personal individual accounts.',
      },
      {
        id: 'cvq2',
        prompt: 'What Nigerian legislation governs personal data protection and digital privacy?',
        options: [
          'Nigeria Data Protection Act (NDPA)',
          'Railway Incorporation Act',
          'Maritime Tariff Ordinance',
          'Stamp Duty Act of 1939',
        ],
        correctIndex: 0,
        explanation: 'The Nigeria Data Protection Act (NDPA) establishes digital privacy and consent obligations.',
      },
      {
        id: 'cvq3',
        prompt: 'Which domain ending is standard for accredited Nigerian tertiary institutions?',
        options: ['.edu.ng', '.xyz', '.shop', '.biz'],
        correctIndex: 0,
        explanation: 'Accredited Nigerian higher institutions typically operate official portals under .edu.ng.',
      },
      {
        id: 'cvq4',
        prompt: 'What does "data minimization" mean?',
        options: [
          'Deleting your entire account daily',
          'Collecting and exposing only the personal information strictly needed for the service',
          'Using weak passwords',
          'Posting everyone’s phone number publicly',
        ],
        correctIndex: 1,
        explanation: 'Data minimization reduces privacy risk by limiting collection and exposure to essential fields.',
      },
      {
        id: 'cvq5',
        prompt: 'Where should Nigerian students confirm any final tertiary admission offer?',
        options: [
          'Random Telegram groups',
          'JAMB CAPS and the institution’s official verified portal',
          'Unverified SMS links',
          'Third-party agent flyers',
        ],
        correctIndex: 1,
        explanation: 'Always confirm admission offers directly via JAMB CAPS and official university portals.',
      },
    ],
  },
];

export const PRACTICE_QUIZZES: PracticeQuiz[] = [
  {
    id: 'quiz-utme-use-of-english',
    title: 'JAMB Use of English & Lexis Practice Test',
    subject: 'Use of English',
    level: 'SSCE / UTME Prep',
    durationMinutes: 10,
    rewardEdu: 30,
    passScorePercent: 70,
    description: 'High-frequency concord, idiomatic usage, and comprehension drill modeled on JAMB UTME English.',
    questions: [
      {
        id: 'ue1',
        prompt: 'Choose the option that best completes the sentence: "Neither the Vice-Chancellor nor the deans ____ at the emergency meeting."',
        options: ['was present', 'were present', 'is present', 'has been present'],
        correctIndex: 1,
        explanation: 'With "neither...nor", the verb agrees with the nearer noun ("the deans" — plural), requiring "were present".',
      },
      {
        id: 'ue2',
        prompt: 'Select the nearest in meaning to the underlined word: "The bursar gave a *candid* assessment of the faculty budget."',
        options: ['deceptive', 'frank and honest', 'delayed', 'secretive'],
        correctIndex: 1,
        explanation: '"Candid" means frank, truthful, and straightforward.',
      },
      {
        id: 'ue3',
        prompt: 'Choose the correct preposition: "The new library wing is adjacent ____ the Faculty of Science."',
        options: ['with', 'from', 'to', 'against'],
        correctIndex: 2,
        explanation: '"Adjacent" always collocates with "to".',
      },
      {
        id: 'ue4',
        prompt: 'Select the correctly spelled word:',
        options: ['Accomodation', 'Acommodation', 'Accommodation', 'Acomodation'],
        correctIndex: 2,
        explanation: '"Accommodation" has double c and double m.',
      },
      {
        id: 'ue5',
        prompt: 'Identify the meaning of the idiom: "To burn the midnight oil"',
        options: [
          'To waste fuel carelessly',
          'To study or work diligently late into the night',
          'To quit an exam early',
          'To argue with a roommate',
        ],
        correctIndex: 1,
        explanation: '"Burn the midnight oil" means working or studying late into the night.',
      },
    ],
  },
  {
    id: 'quiz-utme-math-logic',
    title: 'Quantitative Mathematics & Logic Drill',
    subject: 'Mathematics',
    level: 'UTME / 100 Level',
    durationMinutes: 12,
    rewardEdu: 35,
    passScorePercent: 70,
    description: 'Rapid algebraic percentages, ratios, and probability problems.',
    questions: [
      {
        id: 'ml1',
        prompt: 'A textbook priced at ₦4,000 is discounted by 15%. What is the sale price?',
        options: ['₦3,200', '₦3,400', '₦3,500', '₦3,600'],
        correctIndex: 1,
        explanation: '15% of 4,000 = 600. 4,000 − 600 = ₦3,400.',
      },
      {
        id: 'ml2',
        prompt: 'Solve for x: 3x − 7 = 2x + 5',
        options: ['2', '10', '12', '-2'],
        correctIndex: 2,
        explanation: 'Subtracting 2x gives x − 7 = 5, so x = 12.',
      },
      {
        id: 'ml3',
        prompt: 'If 4 students share ₦24,000 in the ratio 1 : 2 : 2 : 3, how much does the highest share receive?',
        options: ['₦6,000', '₦8,000', '₦9,000', '₦12,000'],
        correctIndex: 2,
        explanation: 'Sum of parts = 1+2+2+3 = 8. Largest share = (3/8) × 24,000 = ₦9,000.',
      },
      {
        id: 'ml4',
        prompt: 'What is the probability of rolling an even number on a fair six-sided die?',
        options: ['1/6', '1/3', '1/2', '2/3'],
        correctIndex: 2,
        explanation: 'Even outcomes are {2, 4, 6} out of 6 total = 3/6 = 1/2.',
      },
      {
        id: 'ml5',
        prompt: 'The perimeter of a square is 36 cm. What is its area?',
        options: ['36 cm²', '64 cm²', '81 cm²', '144 cm²'],
        correctIndex: 2,
        explanation: 'Side length = 36 / 4 = 9 cm. Area = 9² = 81 cm².',
      },
    ],
  },
  {
    id: 'quiz-nigeria-higher-ed',
    title: 'Nigerian Education Systems & Regulatory Readiness',
    subject: 'Education Intelligence',
    level: 'All Learners',
    durationMinutes: 8,
    rewardEdu: 30,
    passScorePercent: 70,
    description: 'Test your knowledge of NUC, NBTE, NCCE, JAMB minimums, and Nigerian institutional charters.',
    questions: [
      {
        id: 'nh1',
        prompt: 'Which statutory body regulates Polytechnics and Monotechnics in Nigeria?',
        options: ['NUC', 'NBTE', 'NCCE', 'COREN'],
        correctIndex: 1,
        explanation: 'The National Board for Technical Education (NBTE) regulates Polytechnics and Monotechnics.',
      },
      {
        id: 'nh2',
        prompt: 'Which commission supervises Colleges of Education awarding the NCE?',
        options: ['NCCE', 'NUC', 'TRCN', 'JAMB'],
        correctIndex: 0,
        explanation: 'The National Commission for Colleges of Education (NCCE) regulates Colleges of Education.',
      },
      {
        id: 'nh3',
        prompt: 'What is the official national JAMB minimum cut-off benchmark for Polytechnics & COEs?',
        options: ['80', '100', '140', '160'],
        correctIndex: 1,
        explanation: 'The national JAMB minimum eligibility mark for Polytechnics and Colleges of Education is 100.',
      },
      {
        id: 'nh4',
        prompt: 'What degree/credential does a Polytechnic graduate receive after completing both ND and HND?',
        options: ['NCE', 'Higher National Diploma (HND)', 'MBBS', 'LL.B'],
        correctIndex: 1,
        explanation: 'Nigerian Polytechnics award the National Diploma (ND) and Higher National Diploma (HND).',
      },
      {
        id: 'nh5',
        prompt: 'Which federal agency regulates Nigerian Universities and approves CCMAS curricula?',
        options: ['NUC', 'NBTE', 'NECO', 'SUBEB'],
        correctIndex: 0,
        explanation: 'The National Universities Commission (NUC) regulates universities across Nigeria.',
      },
    ],
  },
];

export const REWARD_CATALOG: RewardCatalogItem[] = [
  {
    id: 'reward-jamb-pack',
    title: 'JAMB & Post-UTME Intensive Master Pack',
    category: 'Study Pack',
    costEdu: 100,
    description: 'Downloadable high-yield UTME subject combinations, 5.0 CGPA calculator sheet, and Post-UTME prep checklist.',
    deliverableSummary: 'Instant downloadable study bundle & persistent verified pass code.',
  },
  {
    id: 'reward-career-deepdive',
    title: 'Priority AI Career Deep-Dive Pass',
    category: 'AI Pass',
    costEdu: 50,
    description: 'Unlock priority academic advisor badge & printable career roadmap export on your account.',
    deliverableSummary: 'Issued persistent advisor pass code redeemable in Career Guide.',
  },
  {
    id: 'reward-study-circle-boost',
    title: 'Verified Peer Mentor Distinction',
    category: 'Community Badge',
    costEdu: 120,
    description: 'Recognition pass awarded to top community contributors and study circle organizers.',
    deliverableSummary: 'Recorded on your EduSphere Rewards ledger & profile.',
  },
  {
    id: 'reward-transcript-cert-pack',
    title: 'Consolidated Certificate & Learning Portfolio',
    category: 'Academic Export',
    costEdu: 80,
    description: 'Generate an official consolidated summary of your EduSphere verified certificates and EDU achievements.',
    deliverableSummary: 'Generates downloadable verified portfolio summary.',
  },
];
