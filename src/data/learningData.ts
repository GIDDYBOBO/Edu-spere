import { LearningCourse, PracticeQuiz, RewardCatalogItem } from '../types';

export const LEARNING_COURSES: LearningCourse[] = [
  {
    id: 'course-jamb-mastery',
    title: 'JAMB UTME & Post-UTME Strategic Mastery',
    track: 'UTME & Secondary',
    level: 'SSCE / Prospective Applicant',
    estimatedHours: '3.5 Hours',
    rewardEdu: 60,
    passScorePercent: 70,
    instructorOrBody: 'EduSphere Admissions Advisory Panel',
    description:
      'Master UTME subject combinations under the JAMB IBASS framework, O-Level credit alignment, CAPS admission monitoring, and Post-UTME screening tactics across Nigerian universities and polytechnics.',
    lessons: [
      {
        id: 'jamb-l1',
        title: 'Decoding JAMB IBASS & Official Subject Combinations',
        durationMinutes: 25,
        summary:
          'Learn how wrong UTME subject selection causes silent disqualification even with high scores, and how to validate combinations before registration.',
        contentParagraphs: [
          'Every accredited Nigerian tertiary programme is governed by strict UTME and O-Level subject requirements published annually in the JAMB Integrated Brochure and Syllabus System (IBASS). Scoring 290+ in UTME does not guarantee admission if one required subject is missing.',
          'For example, Engineering programmes across NUC-accredited federal and state universities strictly mandate Use of English, Mathematics, Physics, and Chemistry. Substituting Economics or Biology for Chemistry renders the candidate ineligible on CAPS.',
          'Before locking in your UTME registration or Change of Course form, cross-check both the Special Consideration waiver notes and the departmental requirement of your specific target university.',
        ],
        keyTakeaways: [
          'Use of English is compulsory for all UTME candidates across Nigeria.',
          'Verify specific departmental waivers in JAMB IBASS before choosing electives.',
          'Match five O-Level credits (including English and Mathematics) to your chosen faculty.',
        ],
      },
      {
        id: 'jamb-l2',
        title: 'Understanding JAMB CAPS, Merit Cut-Offs & Catchments',
        durationMinutes: 30,
        summary:
          'Understand how Nigerian federal and state universities weight UTME (50%), Post-UTME or O-Level grades, merit lists, catchment area, and ELDS.',
        contentParagraphs: [
          'Admission processing in Nigeria runs centrally through JAMB Central Admissions Processing System (CAPS). Institutions recommend candidates based on Merit, Catchment Area, and Educationally Less Developed States (ELDS) quotas before JAMB gives final statutory approval.',
          'Your aggregate screening score combines UTME points and either Post-UTME CBT scores or weighted O-Level grades (A1, B2, B3, C4–C6). Candidates must upload O-Level results on the JAMB portal early—awaiting results left un-uploaded cannot be cleared on CAPS.',
          'Monitor your CAPS Admission Status weekly during the screening window to accept Transfer Approvals or Admission Offers within the stipulated timeframe.',
        ],
        keyTakeaways: [
          'Upload WAEC/NECO/NABTEB O-Level results to the JAMB portal immediately after release.',
          'Never ignore "Transfer Approval" requests inside your JAMB CAPS dashboard.',
          'Understand national minimum floors (150 Universities, 100 Polytechnics/COEs) versus departmental merit cut-offs.',
        ],
      },
      {
        id: 'jamb-l3',
        title: 'CBT Time Allocation & Post-UTME Screening Readiness',
        durationMinutes: 25,
        summary:
          'Structured pacing techniques for 180 UTME questions in 120 minutes, error elimination, and high-yield revision scheduling.',
        contentParagraphs: [
          'The JAMB CBT examination tests speed and conceptual accuracy: 60 questions in Use of English and 40 questions in each of three other subjects within 120 minutes—roughly 40 seconds per question.',
          'Start with your strongest conceptual sections to secure guaranteed points early, flag calculation-heavy items for a second pass, and avoid last-minute panic guessing.',
          'Consistent timed practice using the official JAMB syllabus topics outperforms memorizing past question letters, since CBT test banks rotate distractor options and phrasing.',
        ],
        keyTakeaways: [
          'Allocate ~35 minutes to Use of English and ~28 minutes per remaining subject.',
          'Study directly from official JAMB syllabus objectives rather than memorizing answer keys.',
          'Practice under timed CBT conditions to build stamina and accuracy.',
        ],
      },
    ],
    quiz: [
      {
        id: 'jq1',
        prompt: 'Which tool serves as the official JAMB reference for checking accredited courses and subject combinations?',
        options: [
          'JAMB IBASS (Integrated Brochure and Syllabus System)',
          'NYSC Senate Mobilization Portal',
          'TETFund Institutional Allocation Portal',
          'WAEC Result Checker Scratch Card Portal',
        ],
        correctIndex: 0,
        explanation:
          'JAMB IBASS is the authoritative system listing UTME subjects, O-Level requirements, and Special Consideration waivers for all Nigerian institutions.',
      },
      {
        id: 'jq2',
        prompt: 'What happens if a candidate scores 275 in UTME but fails to upload their O-Level results to the JAMB CAPS portal?',
        options: [
          'The university automatically reads the WAEC website without upload',
          'The candidate cannot be processed or cleared for admission on CAPS',
          'JAMB converts the UTME score into an automatic Direct Entry pass',
          'O-Level results are only required after graduation',
        ],
        correctIndex: 1,
        explanation:
          'JAMB CAPS requires verified O-Level grades to be uploaded on the candidate profile before an institution’s admission recommendation can be approved.',
      },
      {
        id: 'jq3',
        prompt: 'Which UTME subject combination is universally required for NUC-accredited Civil or Mechanical Engineering?',
        options: [
          'Use of English, Mathematics, Economics, Geography',
          'Use of English, Biology, Chemistry, Physics',
          'Use of English, Mathematics, Physics, Chemistry',
          'Use of English, Mathematics, Technical Drawing, Commerce',
        ],
        correctIndex: 2,
        explanation:
          'Accredited Nigerian engineering faculties require Use of English, Mathematics, Physics, and Chemistry.',
      },
      {
        id: 'jq4',
        prompt: 'Which three statutory admission categories are applied by federal universities alongside departmental screening?',
        options: [
          'Merit, Catchment Area, and ELDS',
          'Seniority, Alumni Legacy, and Hostel Ballot',
          'SIWES, NYSC, and Convocation Rank',
          'Direct Entry, Part-Time, and Distance Learning only',
        ],
        correctIndex: 0,
        explanation:
          'Federal universities allocate admission slots across Merit, Catchment Area, and Educationally Less Developed States (ELDS).',
      },
    ],
  },
  {
    id: 'course-cgpa-excellence',
    title: 'University CGPA, Credit Units & Academic Standing',
    track: 'Undergraduate GST',
    level: '100L – 500L Undergraduate',
    estimatedHours: '2.5 Hours',
    rewardEdu: 55,
    passScorePercent: 70,
    instructorOrBody: 'Academic Standards & Senate Advisory Desk',
    description:
      'Master the NUC 5.00 grading scale, credit-unit weighting, GPA/CGPA calculations, probation thresholds, and structured exam preparation strategies for First Class and Second Class Upper honours.',
    lessons: [
      {
        id: 'cgpa-l1',
        title: 'How the Nigerian 5.00 Grading Scale & Credit Units Work',
        durationMinutes: 20,
        summary:
          'Understand Grade Points (A=5, B=4, C=3, D=2, E=1, F=0), Weighted Grade Points (WGP), and why high-unit courses steer your CGPA.',
        contentParagraphs: [
          'Most NUC-regulated Nigerian universities use the 5.00 Grade Point system: A (70–100%) = 5 points, B (60–69%) = 4, C (50–59%) = 3, D (45–49%) = 2, E (40–44%) = 1, and F (0–39%) = 0. Note that professional programmes such as MBBS and Pharmacy use higher pass floors (often 50%).',
          'Your Grade Point Average (GPA) equals Total Weighted Grade Points divided by Total Registered Credit Units: Sum(Unit × GradePoint) / Sum(Unit). A 4-unit core course affects your semester GPA four times as much as a 1-unit practical.',
          'Early semesters carry enormous leverage because cumulative units are still small—building a strong 100L/200L CGPA creates resilience for tougher 300L–400L core courses.',
        ],
        keyTakeaways: [
          'WGP = Course Credit Units × Grade Point earned.',
          'Prioritize high-unit core courses without neglecting 1–2 unit GST/practical courses.',
          'First Class Honours begins at 4.50–5.00; Second Class Upper spans 3.50–4.49.',
        ],
      },
      {
        id: 'cgpa-l2',
        title: 'Course Registration, Carry-Overs & Probation Rules',
        durationMinutes: 20,
        summary:
          'Avoid costly registration mistakes, excess credit-unit blocks, and understand Senate probation and withdrawal rules.',
        contentParagraphs: [
          'Never sit for an examination in a course you did not formally register on your institution portal within the add/drop deadline—unregistered scores are automatically voided at Senate level.',
          'If you fail a compulsory course (F), it must be re-registered and passed before graduation, even if your overall CGPA stays above 2.00. Carry-overs eat into your maximum allowed credit units per semester (commonly capped at 24 units).',
          'A CGPA dropping below the university’s minimum standing threshold (typically 1.00 or 1.50 depending on Senate regulations) triggers Academic Probation, and consecutive probation years can lead to withdrawal.',
        ],
        keyTakeaways: [
          'Always verify signed/printed course registration forms before departmental deadlines.',
          'Clear compulsory carry-overs immediately so prerequisite chains are not blocked.',
          'Monitor semester credit load limits (usually 15–24 units) to avoid overload.',
        ],
      },
      {
        id: 'cgpa-l3',
        title: 'Continuous Assessment Leverage & Active Recall Studying',
        durationMinutes: 25,
        summary:
          'Capture 30–40% Continuous Assessment (CA) points early and use spaced repetition and past Senate papers effectively.',
        contentParagraphs: [
          'In Nigerian universities and polytechnics, Continuous Assessment (tests, lab reports, term papers, attendance) typically accounts for 30% to 40% of the final course score. Securing 26/30 in CA means you only need 44/70 in the final exam to earn an A.',
          'Replace passive re-reading of handouts with active recall: summarize lecture modules from memory, derive key formulas step-by-step, and solve 5-year departmental past questions under timed conditions.',
          'Form focused 3–5 person peer study circles to teach difficult derivations aloud—teaching reveals conceptual gaps long before exam week.',
        ],
        keyTakeaways: [
          'Treat mid-semester tests and practicals as high-value exam insurance (30–40% of grade).',
          'Use active recall and past Senate papers rather than passive highlighting.',
          'Verify all prerequisite courses before advancing to 300/400 level.',
        ],
      },
    ],
    quiz: [
      {
        id: 'cq1',
        prompt: 'Under the standard NUC 5.00 scale, if you earn an A (5 pts) in a 3-unit course and a B (4 pts) in a 2-unit course, what is your GPA?',
        options: ['4.60', '4.50', '4.20', '4.80'],
        correctIndex: 0,
        explanation: 'Total WGP = (3×5) + (2×4) = 15 + 8 = 23. Divided by 5 total units gives 23 / 5 = 4.60.',
      },
      {
        id: 'cq2',
        prompt: 'Which CGPA band corresponds to Second Class Honours (Upper Division) on a standard 5.00 Nigerian university scale?',
        options: ['4.50 – 5.00', '3.50 – 4.49', '2.40 – 3.49', '1.50 – 2.39'],
        correctIndex: 1,
        explanation: 'On the 5.00 scale, 4.50–5.00 is First Class and 3.50–4.49 is Second Class Upper (2:1).',
      },
      {
        id: 'cq3',
        prompt: 'Why is early semester performance (100L/200L) critical for graduating with First Class or 2:1?',
        options: [
          '300L grades are ignored by Senate',
          'Cumulative credit units are low early on, so strong grades build high base momentum',
          'GST courses carry 10 credit units each',
          'CGPA is calculated solely from 100 Level results',
        ],
        correctIndex: 1,
        explanation: 'Because the denominator of total registered units is smaller in 100L/200L, strong early grades establish a high CGPA foundation.',
      },
      {
        id: 'cq4',
        prompt: 'If Continuous Assessment (CA) carries 30% of a 100-mark course and you score 27/30, how many marks out of 70 do you need in the final exam for an A (70%)?',
        options: ['50/70', '43/70', '60/70', '35/70'],
        correctIndex: 1,
        explanation: '70 - 27 = 43 marks needed out of 70 in the final examination.',
      },
    ],
  },
  {
    id: 'course-scholarship-grants',
    title: 'Nigerian & Global Scholarship Applications Lab',
    track: 'Scholarships & Research',
    level: 'Undergraduate & Postgraduate',
    estimatedHours: '3.0 Hours',
    rewardEdu: 70,
    passScorePercent: 70,
    instructorOrBody: 'EduSphere Grants & Mobility Fellowship Desk',
    description:
      'Build winning applications for Nigerian corporate awards (NNPC/TotalEnergies, Chevron, MTN Foundation, NLNG), Federal/PTDF grants, and global Master’s/PhD fellowships (Chevening, Commonwealth, Erasmus+, DAAD).',
    lessons: [
      {
        id: 'sch-l1',
        title: 'Mapping Nigerian Undergraduate & Postgraduate Funding Tiers',
        durationMinutes: 25,
        summary:
          'Understand eligibility windows across corporate JV scholarships, PTDF/TETFund grants, and state bursaries so you never miss deadlines.',
        contentParagraphs: [
          'In Nigeria, corporate joint-venture undergraduate scholarships (such as NNPC/TotalEnergies, Agbami/Chevron, Shell SPDC, and NLNG) typically target 100L or 200L students with strong O-Level credits and minimum CGPA benchmarks (often 3.50/5.00 or Second Class Upper trajectory).',
          'MTN Foundation Science & Technology and Blind Students Scholarships open annually for 300L students in Nigerian public tertiary institutions.',
          'At postgraduate level, PTDF (Petroleum Technology Development Fund), TETFund Academic Staff Training, Commonwealth Scholarships, Chevening, DAAD, and Erasmus Mundus fund Master’s and PhD studies with full tuition, stipends, and airfare.',
        ],
        keyTakeaways: [
          'Track annual cycles: most Nigerian JV undergraduate scholarships open between May and October.',
          'Prepare official university transcripts, admission letters, and state-of-origin certificates in advance.',
          'Never pay application fees to unverified third-party agents—legitimate scholarships never charge submission fees.',
        ],
      },
      {
        id: 'sch-l2',
        title: 'Writing Compelling Statements of Purpose (SOP) & Leadership Essays',
        durationMinutes: 30,
        summary:
          'Structure persuasive, evidence-backed essays connecting your Nigerian academic background to measurable developmental impact.',
        contentParagraphs: [
          'Scholarship selection committees read hundreds of generic essays claiming passion. Stand out by opening with a specific problem you solved, backing every claim with verifiable metrics, and explaining why your chosen degree equips you to scale that impact.',
          'For global fellowships like Chevening or Commonwealth, align your career trajectory with national development themes (energy transition, public health systems, agritech, fintech inclusion, or education quality).',
          'Keep every paragraph focused: Past Achievement -> Skills Built -> Current Knowledge Gap -> Future Post-Degree Impact Plan.',
        ],
        keyTakeaways: [
          'Replace vague adjectives ("passionate, hardworking") with concrete metrics and outcomes.',
          'Tailor every essay specifically to the sponsor’s mission and development priorities.',
          'Connect academic coursework directly to your post-graduation career roadmap.',
        ],
      },
      {
        id: 'sch-l3',
        title: 'Academic Referees, Verification Dossiers & Aptitude Prep',
        durationMinutes: 25,
        summary:
          'Prepare strong recommendation briefs for lecturers and ace SHL/aptitude tests used in Nigerian corporate scholarship screening.',
        contentParagraphs: [
          'Select referees who taught you in core courses or supervised your final-year/research project and give them at least 3 weeks’ notice along with your CV, transcript, and essay summary so their letters contain rich specifics.',
          'Maintain a clean "Verification Dossier" folder containing high-resolution PDF scans of your WAEC/NECO certificate, JAMB admission letter, school ID card, current stamped semester result, and birth certificate.',
          'Nigerian oil & gas and banking scholarships rely heavily on numerical, verbal, and logical reasoning aptitude tests—timed SHL-style practice is essential.',
        ],
        keyTakeaways: [
          'Provide your CV and brief bullet points to referees 3+ weeks before deadlines.',
          'Keep stamped transcripts and official ID PDFs under 2MB ready for portal uploads.',
          'Practice timed numerical and verbal reasoning drills for Nigerian corporate scholarship tests.',
        ],
      },
    ],
    quiz: [
      {
        id: 'sq1',
        prompt: 'Which red flag almost always indicates a fraudulent scholarship listing?',
        options: [
          'Requiring an official stamped transcript from your university',
          'Demanding an upfront "processing or registration fee" via personal bank transfer',
          'Asking for two academic reference letters',
          'Requiring a 500-word Statement of Purpose',
        ],
        correctIndex: 1,
        explanation:
          'Legitimate Nigerian and international merit scholarships never ask applicants to pay upfront processing fees.',
      },
      {
        id: 'sq2',
        prompt: 'At what academic level do Nigerian Joint Venture scholarships (e.g. NNPC/TotalEnergies, Chevron Agbami) primarily recruit?',
        options: [
          'Final-year Master’s students only',
          '100 Level and 200 Level full-time undergraduates',
          'JSS 1 students only',
          'NYSC Corps members',
        ],
        correctIndex: 1,
        explanation:
          'Most Nigerian corporate JV undergraduate schemes open for 100L or 200L students enrolled in accredited Nigerian tertiary institutions.',
      },
      {
        id: 'sq3',
        prompt: 'What makes a Statement of Purpose persuasive to Chevening, PTDF, or Commonwealth reviewers?',
        options: [
          'Copying a template online and repeating general slogans',
          'Linking verified past achievements, specific degree skills, and measurable post-study impact',
          'Writing 3,000 words beyond the stated limit',
          'Listing only primary school awards',
        ],
        correctIndex: 1,
        explanation:
          'Reviewers score candidates highly when essays demonstrate concrete past evidence, clear programme fit, and realistic post-study impact.',
      },
      {
        id: 'sq4',
        prompt: 'What should you share with a lecturer or employer when requesting a scholarship recommendation letter?',
        options: [
          'Only the deadline date the evening before submission',
          'Nothing—let them guess your grades and goals',
          'At least 3 weeks’ notice with your updated CV, transcript, and essay summary',
          'Your login password so they can edit your profile',
        ],
        correctIndex: 2,
        explanation:
          'Giving referees early notice plus your CV and goals enables detailed, customized endorsements.',
      },
    ],
  },
  {
    id: 'course-digital-literacy',
    title: 'Foundations of Software, Data & Digital Literacy',
    track: 'Tech & Engineering',
    level: 'All Tertiary & Senior Secondary',
    estimatedHours: '2.5 Hours',
    rewardEdu: 45,
    passScorePercent: 70,
    instructorOrBody: 'EduSphere Tech & Computing Faculty',
    description:
      'Build practical digital fluency covering structured data literacy, web architecture basics, cybersecurity hygiene for students, and collaborative Git/documentation workflows.',
    lessons: [
      {
        id: 'dig-l1',
        title: 'Digital Hygiene, Phishing Defense & Account Security',
        durationMinutes: 20,
        summary:
          'Protect university portals, scholarship emails, and academic credentials using MFA, password managers, and domain verification.',
        contentParagraphs: [
          'Nigerian students frequently face spoofed admission, scholarship, and bank phishing links circulating on messaging apps. Always inspect the exact root domain before entering credentials—official federal/institutional portals end in `.edu.ng`, `.gov.ng`, or verified official domains.',
          'Enable app-based Two-Factor Authentication (2FA) on your primary Google account and institutional email, and never reuse the same password across student portals and banking apps.',
        ],
        keyTakeaways: [
          'Verify domain endings (.edu.ng, .gov.ng) carefully before logging in.',
          'Enable 2FA and keep recovery codes backed up offline.',
        ],
      },
      {
        id: 'dig-l2',
        title: 'Data Literacy: Spreadsheets, Formulas & Clean Datasets',
        durationMinutes: 25,
        summary:
          'Use formulas, pivot thinking, and data hygiene checks for lab reports, SIWES logs, and final-year research.',
        contentParagraphs: [
          'Whether in Engineering, Social Sciences, or Medicine, clean tabular datasets accelerate final-year projects. Store raw measurements separately from calculated summary tabs, keep date formats consistent (ISO YYYY-MM-DD), and document units in column headers.',
          'Master core spreadsheet functions such as SUMIFS, AVERAGE, COUNTIFS, XLOOKUP/VLOOKUP, and basic variance checks to validate field survey responses.',
        ],
        keyTakeaways: [
          'Keep raw research data immutable on a dedicated sheet.',
          'Standardize units and ISO dates to prevent formula breakage.',
        ],
      },
      {
        id: 'dig-l3',
        title: 'How Modern Web Apps, APIs & Cloud Databases Work',
        durationMinutes: 25,
        summary:
          'Understand client-server communication, JSON APIs, and authentication boundaries in modern software engineering.',
        contentParagraphs: [
          'Modern educational platforms separate the frontend user interface (running in your browser) from backend servers and databases. When your browser submits a query, it exchanges structured JSON over HTTPS.',
          'Sensitive API secrets and third-party provider keys must remain strictly on backend servers—never embedded in frontend JavaScript bundles where anyone can inspect them.',
        ],
        keyTakeaways: [
          'Frontend code is publicly inspectable in browser developer tools.',
          'Keep private API keys and privileged logic strictly on backend servers.',
        ],
      },
    ],
    quiz: [
      {
        id: 'dq1',
        prompt: 'Why must private third-party API secrets never be placed inside frontend React/browser code?',
        options: [
          'Browsers cannot read JSON responses',
          'Anyone can inspect frontend bundles and network requests to steal the secret',
          'Frontend code cannot run on mobile phones',
          'CSS stops working when secrets are present',
        ],
        correctIndex: 1,
        explanation:
          'All client-side JavaScript is visible to any user via DevTools; private API secrets belong strictly in server-side environment variables.',
      },
      {
        id: 'dq2',
        prompt: 'Which practice protects final-year research datasets from accidental corruption during analysis?',
        options: [
          'Overwriting raw survey columns directly during cleanup',
          'Keeping raw collected data on an untouched tab and transforming data in a separate analysis tab',
          'Deleting header units',
          'Mixing multiple date formats in one column',
        ],
        correctIndex: 1,
        explanation:
          'Keeping raw measurements immutable lets you audit mistakes and re-run calculations safely.',
      },
      {
        id: 'dq3',
        prompt: 'Which habit best defends against scholarship or portal credential phishing?',
        options: [
          'Clicking shortened links without checking the destination domain',
          'Verifying the exact domain (.edu.ng / .gov.ng) and enabling 2FA',
          'Using your date of birth as a universal password',
          'Sharing OTP codes with helpful strangers in group chats',
        ],
        correctIndex: 1,
        explanation:
          'Inspecting exact root domains and enforcing Two-Factor Authentication stops most credential theft attacks.',
      },
      {
        id: 'dq4',
        prompt: 'What data format do modern web browsers and REST APIs most commonly exchange?',
        options: ['JSON', 'BMP bitmap files', 'DOS batch scripts', 'MP3 streams'],
        correctIndex: 0,
        explanation: 'JSON (JavaScript Object Notation) is the standard lightweight format for web APIs.',
      },
    ],
  },
];

export const PRACTICE_QUIZZES: PracticeQuiz[] = [
  {
    id: 'quiz-utme-use-of-english',
    title: 'UTME Use of English & Concord Drill',
    subject: 'Use of English',
    level: 'UTME / SSCE',
    durationMinutes: 10,
    rewardEdu: 30,
    passScorePercent: 60,
    description:
      'Practice subject-verb concord, idiomatic usage, register precision, and stress patterns tested annually in JAMB UTME Use of English.',
    questions: [
      {
        id: 'uq1',
        prompt: 'Choose the option that best completes the sentence: "Neither the Vice-Chancellor nor the Deans ____ ready to postpone matriculation."',
        options: ['is', 'are', 'was', 'has been'],
        correctIndex: 1,
        explanation:
          'With "neither ... nor", the verb agrees with the nearer subject ("the Deans", which is plural), so "are" is correct.',
      },
      {
        id: 'uq2',
        prompt: 'Identify the correctly punctuated academic sentence:',
        options: [
          'The committee submitted its report, however; Senate deferred action.',
          'The committee submitted its report; however, Senate deferred action.',
          'The committee submitted it’s report; however Senate deferred action.',
          'The committee submitted its report: however Senate deferred action.',
        ],
        correctIndex: 1,
        explanation:
          'A conjunctive adverb ("however") linking two independent clauses takes a semicolon before it and a comma after it, and possessive "its" has no apostrophe.',
      },
      {
        id: 'uq3',
        prompt: 'Choose the word nearest in meaning to "ephemeral":',
        options: ['Permanent', 'Short-lived', 'Mandatory', 'Controversial'],
        correctIndex: 1,
        explanation: '"Ephemeral" means lasting for a very short time.',
      },
      {
        id: 'uq4',
        prompt: 'Select the grammatically sound sentence:',
        options: [
          'One of the applicants have submitted forged transcripts.',
          'One of the applicants has submitted forged transcripts.',
          'One of the applicant has submitted forged transcripts.',
          'One of the applicants are submitting forged transcripts.',
        ],
        correctIndex: 1,
        explanation: 'The head noun of "One of the applicants" is singular ("One"), requiring "has".',
      },
      {
        id: 'uq5',
        prompt: 'Choose the option opposite in meaning to "ubiquitous":',
        options: ['Everywhere', 'Rare', 'Rapid', 'Transparent'],
        correctIndex: 1,
        explanation: '"Ubiquitous" means found everywhere; its antonym is "rare".',
      },
    ],
  },
  {
    id: 'quiz-nigerian-edu-governance',
    title: 'Nigerian Regulatory Agencies & Academic Standards',
    subject: 'Civic & Education Systems',
    level: 'All Applicants & Students',
    durationMinutes: 8,
    rewardEdu: 25,
    passScorePercent: 60,
    description:
      'Test your knowledge of Nigeria’s statutory accreditation and examination bodies: NUC, NBTE, NCCE, JAMB, WAEC, NECO, NABTEB, and TETFund.',
    questions: [
      {
        id: 'ng1',
        prompt: 'Which statutory commission regulates degree programmes and institutional accreditation across Nigerian universities?',
        options: ['NBTE', 'NUC', 'NCCE', 'NABTEB'],
        correctIndex: 1,
        explanation: 'The National Universities Commission (NUC) regulates university education in Nigeria.',
      },
      {
        id: 'ng2',
        prompt: 'Which body accredits National Diploma (ND) and Higher National Diploma (HND) programmes in polytechnics?',
        options: ['NCCE', 'NUC', 'NBTE', 'NECO'],
        correctIndex: 2,
        explanation: 'The National Board for Technical Education (NBTE) supervises polytechnics, monotechnics, and technical colleges.',
      },
      {
        id: 'ng3',
        prompt: 'Which commission oversees Nigeria Certificate in Education (NCE) programmes in Colleges of Education?',
        options: ['NCCE', 'JAMB', 'NUC', 'WAEC'],
        correctIndex: 0,
        explanation: 'The National Commission for Colleges of Education (NCCE) regulates teacher education at Colleges of Education.',
      },
      {
        id: 'ng4',
        prompt: 'Which body administers UTME and Central Admissions Processing System (CAPS) for Nigerian tertiary entry?',
        options: ['NECO', 'JAMB', 'NYSC', 'NUC'],
        correctIndex: 1,
        explanation: 'The Joint Admissions and Matriculation Board (JAMB) handles UTME, Direct Entry, and CAPS admission clearance.',
      },
      {
        id: 'ng5',
        prompt: 'What is TETFund’s primary mandate in Nigerian public tertiary education?',
        options: [
          'Issuing SSCE certificates to secondary schools',
          'Intervention funding for infrastructure, research, and staff development in public universities, polytechnics, and COEs',
          'Conducting Post-UTME interviews for private universities',
          'Setting law school bar examination questions',
        ],
        correctIndex: 1,
        explanation:
          'The Tertiary Education Trust Fund (TETFund) provides supplementary public funding for infrastructure, labs, libraries, research grants, and academic staff training.',
      },
    ],
  },
  {
    id: 'quiz-quantitative-math',
    title: 'UTME Mathematics & Quantitative Reasoning Sprint',
    subject: 'Mathematics',
    level: 'UTME / 100 Level',
    durationMinutes: 12,
    rewardEdu: 35,
    passScorePercent: 60,
    description:
      'Sharpen algebra, percentages, ratios, probability, and weighted-average problem solving under exam timing.',
    questions: [
      {
        id: 'mq1',
        prompt: 'A student’s tuition of ₦120,000 receives a 15% merit rebate. How much is payable after the rebate?',
        options: ['₦105,000', '₦102,000', '₦98,000', '₦108,000'],
        correctIndex: 1,
        explanation: '15% of ₦120,000 is ₦18,000; ₦120,000 - ₦18,000 = ₦102,000.',
      },
      {
        id: 'mq2',
        prompt: 'Solve for x: 3(2x - 4) = 2x + 12',
        options: ['x = 4', 'x = 6', 'x = 3', 'x = 8'],
        correctIndex: 1,
        explanation: '6x - 12 = 2x + 12 => 4x = 24 => x = 6.',
      },
      {
        id: 'mq3',
        prompt: 'In a class of 50 students, 30 study Biology and 25 study Chemistry, while 5 study neither. How many study both?',
        options: ['5', '10', '15', '20'],
        correctIndex: 1,
        explanation: 'At least one subject = 50 - 5 = 45. Both = (30 + 25) - 45 = 10.',
      },
      {
        id: 'mq4',
        prompt: 'What is the probability of rolling an even number on a fair six-sided die?',
        options: ['1/6', '1/3', '1/2', '2/3'],
        correctIndex: 2,
        explanation: 'Even faces are {2, 4, 6}, which is 3 out of 6 = 1/2.',
      },
      {
        id: 'mq5',
        prompt: 'If 4 textbooks cost ₦14,000, what is the cost of 7 identical textbooks?',
        options: ['₦21,000', '₦24,500', '₦22,500', '₦28,000'],
        correctIndex: 1,
        explanation: 'Unit price = ₦14,000 / 4 = ₦3,500. 7 × ₦3,500 = ₦24,500.',
      },
    ],
  },
];

export const REWARD_CATALOG: RewardCatalogItem[] = [
  {
    id: 'reward-utme-pack',
    title: 'UTME & Post-UTME Subject Checklist Pack',
    category: 'Study Pack',
    costEdu: 50,
    description:
      'Downloadable subject combination checklist, O-Level credit verifier guide, and CAPS screening milestone calendar.',
    deliverableSummary: 'Instant verification code + downloadable academic guide pass.',
  },
  {
    id: 'reward-cgpa-audit',
    title: '5.00 CGPA Semester Planner & Audit Sheet',
    category: 'Academic Export',
    costEdu: 80,
    description:
      'Structured credit-unit planning pass with target GPA formulas and prerequisite mapping instructions for First Class / 2:1 tracking.',
    deliverableSummary: 'Redemption pass code + downloadable CGPA planning sheet.',
  },
  {
    id: 'reward-ai-advisor-pass',
    title: 'Priority AI Career & Scholarship Dossier Pass',
    category: 'AI Pass',
    costEdu: 120,
    description:
      'Unlocks downloadable career-advisory dossier reference pass for matching NUC-accredited courses, SOP structure, and scholarship checklists.',
    deliverableSummary: 'Verified student pass code stored in your Rewards Wallet.',
  },
  {
    id: 'reward-verified-scholar-badge',
    title: 'EduSphere Verified Peer Mentor Recognition',
    category: 'Community Badge',
    costEdu: 200,
    description:
      'Official community recognition pass awarded to active learners who complete Academy courses and contribute study materials.',
    deliverableSummary: 'Permanent verifiable redemption pass tied to your account.',
  },
];
