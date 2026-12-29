// A finite vocabulary keeps ordinary prose out of the requirements list.
// First spelling is the display name. Each alias maps to exactly one term.
const vocabulary = `JavaScript|JS|ECMAScript
TypeScript|TS
React|ReactJS|React.js|React JS
Node.js|NodeJS|Node JS
Express|Express.js|ExpressJS|Express JS
PostgreSQL|Postgres
MySQL
SQL
SQLite
MongoDB|Mongo DB
NoSQL
Prisma ORM|Prisma
Redis
Java
Spring Boot|SpringBoot
C++
C#
.NET|dotnet
ASP.NET
Python
Django
Flask
FastAPI
Go|Golang
Rust
Ruby
Ruby on Rails|Rails
PHP
Laravel
Swift
Kotlin
Android
iOS
Flutter
React Native
Vue.js|Vue|VueJS
Angular|AngularJS
Svelte
Next.js|NextJS|Next JS
Redux
HTML|HTML5
CSS|CSS3
Tailwind CSS|Tailwind
Sass|SCSS
Bootstrap
Vite
Webpack
GraphQL
REST APIs|RESTful APIs|RESTful API|REST API|RESTful services|RESTful|REST
API development
WebSockets|WebSocket
Microservices
Docker|Dockerization
Kubernetes|K8s
CI/CD|CICD|CI CD|continuous integration|continuous delivery
Jenkins
GitHub Actions
GitLab
GitHub
Git
Linux
Bash
PowerShell
Terraform
Ansible
AWS|Amazon Web Services
Azure|Microsoft Azure
Google Cloud|GCP|Google Cloud Platform
S3
EC2
Lambda
OAuth|OAuth2
JWT
Cybersecurity|Cyber security
Networking
Cloud computing
System design
Data structures
Algorithms
Object-oriented programming|OOP|OOPs
Unit testing|Unit tests
Integration testing|Integration tests
Automated testing|Test automation
Manual testing
Jest
Playwright
Cypress
Selenium
Postman
Jira
Agile
Scrum
Kanban
Machine learning|ML
Artificial intelligence|AI
Deep learning
Natural language processing|NLP
TensorFlow
PyTorch
Pandas
NumPy
scikit-learn|sklearn
Spark|Apache Spark
Hadoop
Kafka
Snowflake
BigQuery
ETL
Data visualization|Data visualisation
Data analysis|Data analytics
Statistics
Tableau
Power BI|PowerBI
Excel|Microsoft Excel
PowerPoint
Figma
Sketch
Adobe Photoshop|Photoshop
Illustrator
UX design|user experience design
UI design|user interface design
Accessibility|WCAG
Wireframing|wireframes
Prototyping
User research
A/B testing
SEO|search engine optimization
Content marketing
Digital marketing
Google Analytics
Social media
Copywriting
Salesforce
CRM
B2B
Lead generation
Sales
Customer service|customer support
Financial modeling|Financial modelling
Financial analysis
Accounting
Bookkeeping
Auditing
Budgeting
Forecasting
Risk management
SAP
Supply chain
Logistics
Operations management
Product management
Project management
Stakeholder management
Communication|communication skills
Leadership
Teamwork|team player
Collaboration
Problem solving
Time management
Mentoring
Quality assurance|QA
Software engineer|software developer|software engineering
Full stack developer|full stack engineer
Frontend developer|front end developer|frontend engineer|front end engineer
Backend developer|back end developer|backend engineer|back end engineer
Web developer|web development
Data scientist|data science
Data analyst
Data engineer|Data engineering
Business analyst
DevOps|DevOps engineer
Product manager
Project manager
Product designer
Graphic design|Graphic designer
Marketing manager
Computer science
Information technology
Bachelor’s degree|bachelor's degree|bachelors degree|bachelor|BSc|B.Tech|B.S.
Master’s degree|master's degree|masters degree|master|MSc|M.Tech|M.S.
MBA
PhD|Ph.D.
PMP
CPA`
function normalize(value) {
  return value
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[‐‑–—_-]/g, " ")
    .replace(/[’]/g, "'")
    .replace(/\s+/g, " ")
    .replace(/ *\/ */g, "/")
}
const aliases = new Map()
for (const row of vocabulary.split("\n")) {
  const terms = row.split("|")
  for (const t of terms) aliases.set(normalize(t), terms[0])
}
const choices = [...aliases.keys()]
  .sort((a, b) => b.length - a.length)
  .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
const pattern = new RegExp("(?<![\\p{L}\\p{N}])(?:" + choices.join("|") + ")(?![\\p{L}\\p{N}+#])", "gu")
function terms(value) {
  // Avoid interpreting the common verb "go" as the programming language.
  return [...normalize(value.replace(/\bgo\b/g, "")).matchAll(pattern)].map((m) => aliases.get(m[0]))
}
export function matchJob(text, job = "", title = "") {
  const needs = new Map(),
    present = new Set(terms(text))
  let group = "mentioned"
  for (const line of job.split(/\n|[.!?]\s+|;|,\s*(?=(?:prefer|nice|optional|must|required))/i)) {
    const optional = /prefer|bonus|a plus|nice[- ]to[- ]have|optional|desirable|not required/i.test(line)
    const required = /must|requir|essential|mandatory|minimum|need(?:ed)?\b/i.test(line)
    const priority = optional ? "preferred" : required ? "required" : group
    if (
      (optional || required) &&
      line.trim().length < 48 &&
      (line.trim().endsWith(":") || !terms(line).length)
    )
      group = priority
    else if (/^(?:about|duties|responsibilities|benefits)/i.test(line.trim())) group = "mentioned"
    for (const term of terms(line)) {
      if (!needs.has(term) || needs.get(term) === "mentioned" || priority === "required")
        needs.set(term, priority)
    }
  }
  if (needs.size) for (const term of terms(title)) if (!needs.has(term)) needs.set(term, "role")
  const all = [...needs].map(([name, priority]) => ({ name, priority }))
  const matched = all.filter((t) => present.has(t.name)),
    missing = all.filter((t) => !present.has(t.name))
  return {
    provided: !!job.trim(),
    matched,
    missing,
    total: all.length,
    percent: all.length ? (100 * matched.length) / all.length : null,
  }
}
