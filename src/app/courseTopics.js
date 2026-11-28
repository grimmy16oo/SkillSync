// Picks a badge for a course post by looking for well-known topics in its title.
// Rules are checked top to bottom and the first match wins, so put specific topics
// (e.g. "Machine Learning") before general ones (e.g. "Python").
// `group` is one of the Discover category chips so the category filter works on posts too.
const WEB = "Web Development";
const PROG = "Programming";
const DATA = "Data & Databases";
const AI = "AI / ML";
const DESIGN = "Design";

const RULES = [
  // AI / ML
  ["Machine Learning", AI, /machine learning|\bml\b|scikit|sklearn/],
  ["Deep Learning", AI, /deep learning|neural network|tensorflow|pytorch|keras/],
  ["Generative AI", AI, /generative|chatgpt|\bllms?\b|prompt engineering|openai/],
  ["Computer Vision", AI, /computer vision|opencv|image processing/],
  ["NLP", AI, /\bnlp\b|natural language/],
  ["Artificial Intelligence", AI, /\bai\b|artificial intelligence/],
  ["Data Science", DATA, /data science|data analy|analytics|pandas|numpy|power ?bi|tableau|statistic/],

  // Security, networks, systems
  ["Cyber Security", PROG, /cyber|security|ethical hacking|hacking|penetration|cryptograph/],
  ["Blockchain", PROG, /blockchain|web3|solidity|ethereum|smart contract/],
  ["Computer Networks", PROG, /computer network|networking|\bccna\b|\bcisco\b|\btcp\b/],
  ["Operating Systems", PROG, /operating system|\bos concepts\b/],
  ["Linux", PROG, /linux|unix|shell scripting|\bbash\b/],
  ["Cloud Computing", PROG, /cloud|\baws\b|azure|\bgcp\b/],
  ["DevOps", PROG, /devops|docker|kubernetes|ci\/cd|jenkins|terraform/],
  ["Git & GitHub", PROG, /\bgit\b|github|version control/],

  // Problem solving and CS fundamentals
  ["Competitive Programming", PROG, /competitive programming|codeforces|\bicpc\b|olympiad|leetcode|problem solving/],
  ["Data Structures", PROG, /data structure/],
  ["Algorithms", PROG, /algorithm/],
  ["Compiler Design", PROG, /compiler/],
  ["Theory of Computation", PROG, /theory of computation|automata/],
  ["Computer Architecture", PROG, /computer architecture|digital logic|assembly|microprocessor|verilog|vhdl/],
  ["Discrete Math", PROG, /discrete math|linear algebra|calculus|probability|numerical/],
  ["System Design", PROG, /system design|software architecture|microservice/],
  ["Software Engineering", PROG, /software engineering|design pattern|clean code|software testing|\bqa\b|selenium|unit test/],

  // Databases
  ["NoSQL & MongoDB", DATA, /mongo|nosql|firebase|firestore|redis/],
  ["SQL", DATA, /\bsql\b|mysql|postgres|sqlite|oracle/],
  ["Databases", DATA, /database|\bdbms\b/],

  // Mobile / games / hardware
  ["Mobile Development", PROG, /react native|flutter|android|kotlin|\bios\b|swift|mobile app|app development/],
  ["Game Development", PROG, /game dev|unity|unreal|godot/],
  ["IoT & Robotics", PROG, /arduino|raspberry|embedded|\biot\b|robotics|microcontroller/],

  // Web frameworks, then web in general
  ["React", WEB, /\breact\b/],
  ["Next.js", WEB, /\bnext\.?js\b/],
  ["Vue", WEB, /\bvue(\.?js)?\b/],
  ["Angular", WEB, /\bangular/],
  ["Node.js", WEB, /\bnode\.?js\b|\bexpress\.?js\b/],
  ["Django", WEB, /django/],
  ["Flask", WEB, /\bflask\b|fastapi/],
  ["Laravel & PHP", WEB, /laravel|\bphp\b/],
  ["Spring Boot", WEB, /spring boot|\bspring\b/],
  ["TypeScript", WEB, /typescript/],
  ["JavaScript", WEB, /javascript|\bjs\b|es6/],
  ["HTML & CSS", WEB, /\bhtml\b|\bcss\b|tailwind|bootstrap|\bsass\b/],
  ["Web Development", WEB, /web ?dev|website|front-?end|back-?end|full[- ]?stack|web design|wordpress|\bapi\b|\brest\b/],

  // Programming languages
  ["Python", PROG, /python/],
  ["Java", PROG, /\bjava\b/],
  ["C++", PROG, /\bc\+\+|\bcpp\b/],
  ["C#", PROG, /\bc#|\.net\b|asp\.net/],
  ["C Programming", PROG, /\bc programming\b|\bc language\b|\bc for\b/],
  ["Go", PROG, /golang|\bgo (programming|language)\b/],
  ["Rust", PROG, /\brust\b/],
  ["OOP", PROG, /\boop\b|object[- ]oriented/],
  ["Programming", PROG, /programming|coding|\bcode\b|software|developer|development/],

  // Design
  ["Graphic Design", DESIGN, /graphic|photoshop|illustrator|canva|logo|poster/],
  ["UI/UX Design", DESIGN, /ui\/ux|\bux\b|\bui\b|figma|adobe xd|wireframe|prototype/],
  ["Video Editing", DESIGN, /video edit|premiere|after effects|motion graphics|animation|davinci/],
  ["3D & Animation", DESIGN, /blender|\b3d\b|maya/],
  ["Design", DESIGN, /\bdesign\b/],

  // Career and business skills students often teach each other
  ["Marketing", null, /marketing|\bseo\b|\bsmm\b|\bsmo\b|social media|facebook ads|branding|advertis/],
  ["Freelancing", null, /freelanc|fiverr|upwork/],
  ["Project Management", null, /project management|product management|\bscrum\b|\bagile\b|kanban/],
  ["Content Writing", null, /content writing|copywriting|\bblog|technical writing/],
  ["Research & Writing", null, /research|thesis|paper writing|latex|academic writing/],
  ["English & Communication", null, /english|communication|\bielts\b|\btoefl\b|public speaking|presentation/],
  ["Excel", null, /excel|spreadsheet|google sheets/],
  ["Career Prep", null, /interview|resume|\bcv\b|career|job prep|linkedin/],
  ["Entrepreneurship", null, /startup|entrepreneur|business/],
];

export function getCourseTopic(title = "") {
  const text = String(title).toLowerCase();
  const match = RULES.find(([, , pattern]) => pattern.test(text));
  return match ? { label: match[0], group: match[1] } : { label: "Community", group: null };
}