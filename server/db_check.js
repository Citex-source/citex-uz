import 'dotenv/config';
import { sequelize } from './config/db.js';
const queries = [
  'SELECT COUNT(*) as c FROM articles',
  "SELECT COUNT(*) as c FROM articles WHERE pdfUrl IS NOT NULL AND pdfUrl != ''",
  "SELECT COUNT(*) as c FROM articles WHERE abstract IS NOT NULL AND LENGTH(abstract) > 50",
  'SELECT COUNT(*) as c FROM article_content',
  "SELECT pdfUrl FROM articles WHERE pdfUrl != '' AND pdfUrl IS NOT NULL LIMIT 5",
  'SELECT COUNT(*) as c FROM article_keywords',
  'SELECT keyword, COUNT(*) as cnt FROM article_keywords GROUP BY keyword ORDER BY cnt DESC LIMIT 10',
];
for (const q of queries) {
  const [rows] = await sequelize.query(q);
  console.log(JSON.stringify(rows));
}
process.exit(0);
