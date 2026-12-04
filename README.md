# 🎓 EduSphere Nigeria

### Taking Education to the World Through Technology.

EduSphere Nigeria is an education technology platform designed to connect Nigeria's educational ecosystem in one place. It aims to make educational information more accessible, encourage learning and collaboration, recognize academic achievements, and create new opportunities for students and educational institutions.

By bringing together institutional information, learning resources, educational communities, and blockchain-powered achievement verification, EduSphere seeks to build a more connected and rewarding educational experience.

![EduSphere Nigeria]([edusphere-banner.png](https://github.com/GIDDYBOBO/Edu-spere/blob/55e89ea5f7696588b4efc12b49be7ebe3be9e2fd/edusphere-banner.png.png)

**Project:** EduSphere Nigeria and soon the whole world 
**Category:** Education Technology · EdTech · Web3 · Blockchain  
**Blockchain Ecosystem:** Meta Earth Network  
**Development Environment:** Google AI Studio  
**Project Status:** Active Development

---

## 🌍 The Vision

Education is one of the most important foundations of national development, yet accessing reliable educational information and opportunities can be unnecessarily difficult.

Students often have to visit multiple platforms to find school information, admission requirements, scholarships, learning resources, academic opportunities, and relevant educational updates.

EduSphere Nigeria aims to address this fragmentation by creating a unified digital ecosystem where students, educators, institutions, and other education stakeholders can connect and benefit from accessible educational information and technology.

Our vision is simple:

**Take Nigeria's educational ecosystem to the world through technology.**

---

## 🚨 The Problem

The Nigerian education ecosystem faces several challenges:

- Fragmented educational information across multiple websites and platforms.
- Difficulty finding reliable information about schools and institutions.
- Limited access to centralized admission and scholarship information.
- Inadequate visibility for students' academic achievements and contributions.
- Limited opportunities for students to collaborate and share educational resources.
- Few integrated systems that recognize and reward meaningful learning activities.
- Limited use of verifiable digital credentials and blockchain technology in everyday educational experiences.

EduSphere is being developed to help bridge these gaps.

---

## 💡 The Solution

EduSphere Nigeria brings several educational services into one connected platform.

Instead of treating school information, learning, student engagement, and academic recognition as separate experiences, EduSphere aims to connect them through a unified ecosystem.

### Core Platform Features

#### 1. 🏫 Educational Institution Directory

A centralized directory of Nigerian educational institutions, including:

- Nursery and primary schools.
- Secondary schools.
- Polytechnics.
- Colleges of Education.
- Universities.
- Public and private institutions.
- Federal and state institutions.

The long-term goal is to provide useful institutional profiles containing relevant information, achievements, academic programmes, and other verified details.

#### 2. 📰 Educational News and Updates

A dedicated educational information hub designed to bring relevant updates to users, including:

- Admission announcements.
- JAMB and examination updates.
- Scholarship opportunities.
- Education policies.
- Institutional announcements.
- Academic competitions.
- Other important education-related developments.

The goal is to prioritize relevant information and reliable sources.

#### 3. 📚 Learning Academy

EduSphere is designed to encourage continuous learning through educational activities such as:

- Courses.
- Practice quizzes.
- Learning challenges.
- Assessments.
- Educational resources.
- Certificates and learning achievements.

#### 4. 👥 Student Communities

A collaborative environment where students can eventually:

- Ask academic questions.
- Share knowledge.
- Contribute educational resources.
- Participate in discussions.
- Connect with other learners.
- Support one another academically.

#### 5. 🏆 Student Recognition and Achievements

EduSphere aims to give visibility to students who demonstrate academic excellence, creativity, consistency, and meaningful contributions.

Future possibilities include:

- Student achievement profiles.
- Academic recognition.
- Competitions and challenges.
- Institution-level achievements.
- Community recognition.
- Student rankings based on transparent and carefully designed criteria.

#### 6. 🎁 EduSphere EDU Rewards

EduSphere introduces an educational reward-point concept called **EDU**.

Students can earn EDU through eligible educational activities, such as:

- Completing approved courses.
- Passing practice quizzes.
- Participating in learning challenges.
- Contributing verified educational resources.
- Making approved community contributions.
- Demonstrating verified academic achievements.

EDU is an EduSphere reward-point unit. It is not currently a cryptocurrency, does not represent cash, and has no fixed exchange rate with MEC.

---

## ⛓️ Meta Earth Network Integration

EduSphere is exploring the use of the Meta Earth Network to make educational achievements independently verifiable.

The integration is intended to move beyond simply connecting a blockchain wallet.

The goal is to create a meaningful connection between educational activities and verifiable on-chain records.

### Why Meta Earth?

Meta Earth provides a blockchain ecosystem that EduSphere is exploring for:

- Wallet-based identity association.
- ME identity integration.
- Educational reward verification.
- On-chain records of verified learning achievements.
- Transparent verification of reward claims.

### Current Integration Work

The project has developed the following integration components:

- Meta Earth wallet connection architecture.
- EVM and Cosmos wallet verification flows.
- ME identity lookup integration.
- Wallet ownership verification through signed challenges.
- Transaction lookup and verification infrastructure.
- A locally compiled EduSphere Reward Registry smart contract.
- Server-authoritative reward validation.
- Server-attested learning assessment architecture.

Some components remain dependent on external network access, persistent infrastructure, and partner approval.

### EduSphere Reward Registry

EduSphere has developed a non-financial smart contract architecture called `EduSphereRewardRegistry`.

Its purpose is to record and verify eligible educational reward claims.

The registry is designed to:

- Record authorized reward claims.
- Associate claims with student wallet addresses.
- Prevent duplicate claims.
- Identify educational activity categories.
- Emit verifiable claim events.
- Allow public verification of recorded claims.
- Restrict claim creation to authorized issuers.

**Important:** The contract is not an ERC-20 token. It does not create transferable balances, provide cash redemption, or establish an EDU-to-MEC exchange rate.

The contract has been compiled and tested locally. It has not yet been deployed to Meta Earth testnet or mainnet.

---

## 🔐 Security and Trust

Security and data integrity are important parts of EduSphere's development.

Current implementation work includes:

- Firebase authentication and backend token verification.
- Server-side authorization checks.
- Wallet ownership verification using cryptographic signatures.
- Single-use wallet verification challenges.
- Server-authoritative reward calculations.
- HMAC-signed learning attestations.
- Duplicate reward claim protection.
- Issuer authorization and revocation controls.
- Smart contract pause functionality.
- Two-step contract ownership transfer.
- Backend-only environment variable configuration.

The project also follows an important security principle:

**Private keys and wallet recovery phrases should never be requested from students or stored in frontend application code.**

Production reward issuance remains disabled until persistent storage, runtime permissions, and verified Meta Earth EVM connectivity are established.

---

## 🛠️ Technology and Infrastructure

The project uses or explores the following technologies:

| Technology | Purpose |
|---|---|
| Google AI Studio | Development environment |
| React / TypeScript | Application development |
| Vite | Application build tooling |
| Firebase Authentication | User authentication |
| Cloud Firestore | Application data and persistence |
| Node.js / Express | Backend services |
| Solidity 0.8.17 | Reward registry smart contract |
| EthereumJS VM | Local EVM contract testing |
| ethers.js | EVM interaction |
| Meta Earth Network | Blockchain identity and verification |
| Cosmos ecosystem tooling | Wallet and identity integration |
| HMAC-SHA256 | Server-side learning attestations |

Technology and integration details may evolve as development progresses.

---

## 🗺️ Development Roadmap

EduSphere is being developed incrementally, with emphasis on preserving existing functionality and validating important features before expanding the platform.

### Phase 1 — Core Education Platform

- [x] Establish the EduSphere Nigeria project.
- [x] Develop the main education platform.
- [x] Integrate Firebase Authentication.
- [x] Integrate Cloud Firestore.
- [ ] Complete the full institutional verification and publication workflow.
- [ ] Expand verified Nigerian institution information.
- [ ] Strengthen educational news ingestion and source verification.

### Phase 2 — Meta Earth Integration

- [x] Develop wallet connection architecture.
- [x] Implement wallet ownership verification.
- [x] Implement ME identity lookup architecture.
- [x] Implement transaction verification infrastructure.
- [ ] Complete persistent wallet identity storage.
- [ ] Complete external ME Pass partner integration where approval is required.
- [ ] Verify reliable Meta Earth EVM RPC connectivity.

### Phase 3 — Educational Rewards

- [x] Design EduSphere EDU reward-point architecture.
- [x] Develop the EduSphere Reward Registry contract.
- [x] Compile the contract locally.
- [x] Complete initial local contract tests.
- [x] Implement server-authoritative reward validation.
- [x] Implement server-attested assessment grading.
- [x] Harden duplicate claim and recovery logic.
- [ ] Complete production infrastructure validation.
- [ ] Complete persistent reward claim storage.
- [ ] Obtain approval for controlled testnet deployment.
- [ ] Deploy and verify the contract after prerequisites are satisfied.

### Phase 4 — Ecosystem Expansion

Planned future development includes:

- Student communities and discussion spaces.
- Expanded educational resources.
- Additional courses and learning pathways.
- Digital certificates and achievement verification.
- Student competitions and recognition.
- Improved institutional profiles.
- Additional educational partnerships.
- Expanded reward and contribution systems.

---

## 🎯 The Long-Term Goal

EduSphere aims to become more than an education information website.

It is being developed as a connected educational ecosystem where:

- Students discover opportunities.
- Institutions gain visibility.
- Educators share knowledge.
- Learners access educational resources.
- Achievements receive recognition.
- Learning contributions can be rewarded.
- Verified educational achievements can be independently checked.

The long-term ambition is to create a platform that can grow beyond Nigeria and connect educational opportunities across borders.

---

## 🤝 Contributing

EduSphere is an evolving project, and collaboration can help improve its reach and usefulness.

Potential areas for contribution include:

- Frontend development.
- Backend engineering.
- Blockchain integration.
- Cybersecurity.
- Educational content and research.
- Institutional data verification.
- UI/UX design.
- Testing and documentation.

Contributions should preserve existing functionality and follow the project's security and data-integrity principles.

Please open an issue to discuss substantial changes before submitting a pull request.

---

## 🔒 Responsible Disclosure

If you discover a security vulnerability, please avoid publicly exposing sensitive implementation details, credentials, private keys, or student information.

Report security concerns privately to the project maintainers.

Never submit real credentials, private keys, wallet recovery phrases, or production secrets in GitHub issues or pull requests.

---

## 📌 Project Status

EduSphere Nigeria is under active development.

The platform has an existing application, Firebase integration, Meta Earth integration work, and a locally tested educational reward registry.

Some capabilities are still being validated, particularly persistent wallet and reward storage, external EVM connectivity, and controlled on-chain deployment.

This repository represents an evolving project. Features described as planned or in development should not be interpreted as fully operational production services.

---

## 🌱 Our Mission

We believe access to education should not be limited by fragmented information, inaccessible opportunities, or a lack of recognition.

By combining education technology, community participation, and verifiable digital infrastructure, EduSphere Nigeria aims to make learning more accessible, connected, and rewarding.

**EduSphere Nigeria — Taking Education to the World Through Technology.**

---

*Built with ambition, technology, and a vision for the future of education.*
