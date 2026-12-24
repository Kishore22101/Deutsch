const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
// Load .env for local development if present
try {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    fs.readFileSync(envPath, 'utf8').split(/\r?\n/).forEach(line => {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
      }
    });
  }
} catch (e) {}
const BASE_DIR = __dirname; // Deutsch folder

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

let localSubmissionsMemory = [
  {
    "id": "sub-01-kishore-hard3",
    "candidateName": "Kishore",
    "difficulty": "Equations – Hard Set 3",
    "difficultyKey": "hard_t3",
    "subtest": "math",
    "questionCount": 20,
    "score": 19,
    "total": 20,
    "percentage": 95,
    "timeTakenSeconds": 892,
    "timeTakenFormatted": "14m 52s",
    "timeLeftFormatted": "10m 08s",
    "submittedAt": "2026-11-20 09:14",
    "status": "Completed",
    "details": [
      {
        "q": 1,
        "u": {
          "A": "20",
          "B": "5",
          "C": "17",
          "D": "5"
        },
        "s": {
          "A": 20,
          "B": 5,
          "C": 17,
          "D": 5
        },
        "c": true
      },
      {
        "q": 2,
        "u": {
          "A": "17",
          "B": "5",
          "C": "20",
          "D": "16"
        },
        "s": {
          "A": 17,
          "B": 5,
          "C": 20,
          "D": 16
        },
        "c": true
      },
      {
        "q": 3,
        "u": {
          "A": "3",
          "B": "4",
          "C": "10",
          "D": "12"
        },
        "s": {
          "A": 3,
          "B": 4,
          "C": 10,
          "D": 12
        },
        "c": true
      },
      {
        "q": 4,
        "u": {
          "A": "12",
          "B": "7",
          "C": "14",
          "D": "15"
        },
        "s": {
          "A": 12,
          "B": 7,
          "C": 14,
          "D": 15
        },
        "c": true
      },
      {
        "q": 5,
        "u": {
          "A": "18",
          "B": "3",
          "C": "11",
          "D": "12"
        },
        "s": {
          "A": 18,
          "B": 3,
          "C": 11,
          "D": 12
        },
        "c": true
      },
      {
        "q": 6,
        "u": {
          "A": "15",
          "B": "3",
          "C": "5",
          "D": "3"
        },
        "s": {
          "A": 15,
          "B": 3,
          "C": 5,
          "D": 3
        },
        "c": true
      },
      {
        "q": 7,
        "u": {
          "A": "15",
          "B": "13",
          "C": "5",
          "D": "5"
        },
        "s": {
          "A": 15,
          "B": 13,
          "C": 5,
          "D": 5
        },
        "c": true
      },
      {
        "q": 8,
        "u": {
          "A": "15",
          "B": "4",
          "C": "7",
          "D": "11"
        },
        "s": {
          "A": 15,
          "B": 4,
          "C": 7,
          "D": 11
        },
        "c": true
      },
      {
        "q": 9,
        "u": {
          "A": "6",
          "B": "10",
          "C": "8",
          "D": "12"
        },
        "s": {
          "A": 6,
          "B": 10,
          "C": 8,
          "D": 12
        },
        "c": true
      },
      {
        "q": 10,
        "u": {
          "A": "8",
          "B": "4",
          "C": "5",
          "D": "12"
        },
        "s": {
          "A": 8,
          "B": 4,
          "C": 5,
          "D": 12
        },
        "c": true
      },
      {
        "q": 11,
        "u": {
          "A": "10",
          "B": "6",
          "C": "10",
          "D": "12"
        },
        "s": {
          "A": 8,
          "B": 6,
          "C": 10,
          "D": 12
        },
        "c": false
      },
      {
        "q": 12,
        "u": {
          "A": "12",
          "B": "4",
          "C": "17",
          "D": "15"
        },
        "s": {
          "A": 12,
          "B": 4,
          "C": 17,
          "D": 15
        },
        "c": true
      },
      {
        "q": 13,
        "u": {
          "A": "12",
          "B": "4",
          "C": "6",
          "D": "6"
        },
        "s": {
          "A": 12,
          "B": 4,
          "C": 6,
          "D": 6
        },
        "c": true
      },
      {
        "q": 14,
        "u": {
          "A": "11",
          "B": "3",
          "C": "11",
          "D": "13"
        },
        "s": {
          "A": 11,
          "B": 3,
          "C": 11,
          "D": 13
        },
        "c": true
      },
      {
        "q": 15,
        "u": {
          "A": "6",
          "B": "13",
          "C": "3",
          "D": "12"
        },
        "s": {
          "A": 6,
          "B": 13,
          "C": 3,
          "D": 12
        },
        "c": true
      },
      {
        "q": 16,
        "u": {
          "A": "18",
          "B": "6",
          "C": "15",
          "D": "15"
        },
        "s": {
          "A": 18,
          "B": 6,
          "C": 15,
          "D": 15
        },
        "c": true
      },
      {
        "q": 17,
        "u": {
          "A": "10",
          "B": "6",
          "C": "16",
          "D": "18"
        },
        "s": {
          "A": 10,
          "B": 6,
          "C": 16,
          "D": 18
        },
        "c": true
      },
      {
        "q": 18,
        "u": {
          "A": "7",
          "B": "4",
          "C": "14",
          "D": "12"
        },
        "s": {
          "A": 7,
          "B": 4,
          "C": 14,
          "D": 12
        },
        "c": true
      },
      {
        "q": 19,
        "u": {
          "A": "20",
          "B": "2",
          "C": "8",
          "D": "5"
        },
        "s": {
          "A": 20,
          "B": 2,
          "C": 8,
          "D": 5
        },
        "c": true
      },
      {
        "q": 20,
        "u": {
          "A": "11",
          "B": "5",
          "C": "6",
          "D": "15"
        },
        "s": {
          "A": 11,
          "B": 5,
          "C": 6,
          "D": 15
        },
        "c": true
      }
    ]
  },
  {
    "id": "sub-02-kishore-hard2",
    "candidateName": "Kishore",
    "difficulty": "Equations – Hard Set 2",
    "difficultyKey": "hard_t2",
    "subtest": "math",
    "questionCount": 20,
    "score": 18,
    "total": 20,
    "percentage": 90,
    "timeTakenSeconds": 900,
    "timeTakenFormatted": "15m 00s",
    "timeLeftFormatted": "10m 00s",
    "submittedAt": "2026-11-20 08:04",
    "status": "Completed",
    "details": [
      {
        "q": 1,
        "u": {
          "A": "12",
          "B": "2",
          "C": "7",
          "D": "8"
        },
        "s": {
          "A": 12,
          "B": 2,
          "C": 7,
          "D": 8
        },
        "c": true
      },
      {
        "q": 2,
        "u": {
          "A": "18",
          "B": "7",
          "C": "16",
          "D": "18"
        },
        "s": {
          "A": 18,
          "B": 7,
          "C": 16,
          "D": 18
        },
        "c": true
      },
      {
        "q": 3,
        "u": {
          "A": "20",
          "B": "17",
          "C": "3",
          "D": "5"
        },
        "s": {
          "A": 20,
          "B": 17,
          "C": 3,
          "D": 5
        },
        "c": true
      },
      {
        "q": 4,
        "u": {
          "A": "13",
          "B": "5",
          "C": "7",
          "D": "7"
        },
        "s": {
          "A": 13,
          "B": 5,
          "C": 7,
          "D": 7
        },
        "c": true
      },
      {
        "q": 5,
        "u": {
          "A": "5",
          "B": "7",
          "C": "9",
          "D": "10"
        },
        "s": {
          "A": 5,
          "B": 7,
          "C": 9,
          "D": 10
        },
        "c": true
      },
      {
        "q": 6,
        "u": {
          "A": "19",
          "B": "5",
          "C": "8",
          "D": "5"
        },
        "s": {
          "A": 19,
          "B": 5,
          "C": 8,
          "D": 5
        },
        "c": true
      },
      {
        "q": 7,
        "u": {
          "A": "5",
          "B": "3",
          "C": "7",
          "D": "12"
        },
        "s": {
          "A": 3,
          "B": 3,
          "C": 7,
          "D": 12
        },
        "c": false
      },
      {
        "q": 8,
        "u": {
          "A": "17",
          "B": "5",
          "C": "11",
          "D": "19"
        },
        "s": {
          "A": 17,
          "B": 5,
          "C": 11,
          "D": 19
        },
        "c": true
      },
      {
        "q": 9,
        "u": {
          "A": "8",
          "B": "4",
          "C": "6",
          "D": "4"
        },
        "s": {
          "A": 8,
          "B": 4,
          "C": 6,
          "D": 4
        },
        "c": true
      },
      {
        "q": 10,
        "u": {
          "A": "16",
          "B": "4",
          "C": "7",
          "D": "10"
        },
        "s": {
          "A": 16,
          "B": 4,
          "C": 7,
          "D": 10
        },
        "c": true
      },
      {
        "q": 11,
        "u": {
          "A": "5",
          "B": "4",
          "C": "4",
          "D": "10"
        },
        "s": {
          "A": 5,
          "B": 4,
          "C": 4,
          "D": 10
        },
        "c": true
      },
      {
        "q": 12,
        "u": {
          "A": "17",
          "B": "4",
          "C": "6",
          "D": "14"
        },
        "s": {
          "A": 17,
          "B": 4,
          "C": 6,
          "D": 14
        },
        "c": true
      },
      {
        "q": 13,
        "u": {
          "A": "14",
          "B": "3",
          "C": "8",
          "D": "12"
        },
        "s": {
          "A": 12,
          "B": 3,
          "C": 8,
          "D": 12
        },
        "c": false
      },
      {
        "q": 14,
        "u": {
          "A": "14",
          "B": "5",
          "C": "3",
          "D": "20"
        },
        "s": {
          "A": 14,
          "B": 5,
          "C": 3,
          "D": 20
        },
        "c": true
      },
      {
        "q": 15,
        "u": {
          "A": "6",
          "B": "4",
          "C": "7",
          "D": "3"
        },
        "s": {
          "A": 6,
          "B": 4,
          "C": 7,
          "D": 3
        },
        "c": true
      },
      {
        "q": 16,
        "u": {
          "A": "5",
          "B": "2",
          "C": "8",
          "D": "1"
        },
        "s": {
          "A": 5,
          "B": 2,
          "C": 8,
          "D": 1
        },
        "c": true
      },
      {
        "q": 17,
        "u": {
          "A": "4",
          "B": "6",
          "C": "11",
          "D": "12"
        },
        "s": {
          "A": 4,
          "B": 6,
          "C": 11,
          "D": 12
        },
        "c": true
      },
      {
        "q": 18,
        "u": {
          "A": "12",
          "B": "5",
          "C": "13",
          "D": "16"
        },
        "s": {
          "A": 12,
          "B": 5,
          "C": 13,
          "D": 16
        },
        "c": true
      },
      {
        "q": 19,
        "u": {
          "A": "12",
          "B": "3",
          "C": "9",
          "D": "12"
        },
        "s": {
          "A": 12,
          "B": 3,
          "C": 9,
          "D": 12
        },
        "c": true
      },
      {
        "q": 20,
        "u": {
          "A": "3",
          "B": "2",
          "C": "5",
          "D": "5"
        },
        "s": {
          "A": 3,
          "B": 2,
          "C": 5,
          "D": 5
        },
        "c": true
      }
    ]
  },
  {
    "id": "sub-03-dharun-hard1",
    "candidateName": "Dharun S",
    "difficulty": "Equations – Hard Set 1",
    "difficultyKey": "hard_t1",
    "subtest": "math",
    "questionCount": 20,
    "score": 18,
    "total": 20,
    "percentage": 90,
    "timeTakenSeconds": 1399,
    "timeTakenFormatted": "23m 19s",
    "timeLeftFormatted": "1m 41s",
    "submittedAt": "2026-11-19 22:11",
    "status": "Completed",
    "details": [
      {
        "q": 1,
        "u": {
          "A": "16",
          "B": "10",
          "C": "6",
          "D": "4"
        },
        "s": {
          "A": 16,
          "B": 10,
          "C": 6,
          "D": 4
        },
        "c": true
      },
      {
        "q": 2,
        "u": {
          "A": "8",
          "B": "3",
          "C": "12",
          "D": "12"
        },
        "s": {
          "A": 8,
          "B": 3,
          "C": 12,
          "D": 12
        },
        "c": true
      },
      {
        "q": 3,
        "u": {
          "A": "5",
          "B": "8",
          "C": "13",
          "D": "15"
        },
        "s": {
          "A": 5,
          "B": 8,
          "C": 13,
          "D": 15
        },
        "c": true
      },
      {
        "q": 4,
        "u": {
          "A": "13",
          "B": "7",
          "C": "13",
          "D": "17"
        },
        "s": {
          "A": 13,
          "B": 7,
          "C": 13,
          "D": 17
        },
        "c": true
      },
      {
        "q": 5,
        "u": {
          "A": "7",
          "B": "2",
          "C": "2",
          "D": "6"
        },
        "s": {
          "A": 7,
          "B": 2,
          "C": 2,
          "D": 6
        },
        "c": true
      },
      {
        "q": 6,
        "u": {
          "A": "20",
          "B": "7",
          "C": "14",
          "D": "16"
        },
        "s": {
          "A": 20,
          "B": 7,
          "C": 14,
          "D": 16
        },
        "c": true
      },
      {
        "q": 7,
        "u": {
          "A": "22",
          "B": "15",
          "C": "10",
          "D": "5"
        },
        "s": {
          "A": 20,
          "B": 15,
          "C": 10,
          "D": 5
        },
        "c": false
      },
      {
        "q": 8,
        "u": {
          "A": "11",
          "B": "4",
          "C": "14",
          "D": "13"
        },
        "s": {
          "A": 11,
          "B": 4,
          "C": 14,
          "D": 13
        },
        "c": true
      },
      {
        "q": 9,
        "u": {
          "A": "3",
          "B": "8",
          "C": "4",
          "D": "6"
        },
        "s": {
          "A": 3,
          "B": 8,
          "C": 4,
          "D": 6
        },
        "c": true
      },
      {
        "q": 10,
        "u": {
          "A": "16",
          "B": "5",
          "C": "10",
          "D": "20"
        },
        "s": {
          "A": 16,
          "B": 5,
          "C": 10,
          "D": 20
        },
        "c": true
      },
      {
        "q": 11,
        "u": {
          "A": "9",
          "B": "4",
          "C": "15",
          "D": "16"
        },
        "s": {
          "A": 9,
          "B": 4,
          "C": 15,
          "D": 16
        },
        "c": true
      },
      {
        "q": 12,
        "u": {
          "A": "7",
          "B": "2",
          "C": "6",
          "D": "7"
        },
        "s": {
          "A": 7,
          "B": 2,
          "C": 6,
          "D": 7
        },
        "c": true
      },
      {
        "q": 13,
        "u": {
          "A": "6",
          "B": "3",
          "C": "11",
          "D": "2"
        },
        "s": {
          "A": 4,
          "B": 3,
          "C": 11,
          "D": 2
        },
        "c": false
      },
      {
        "q": 14,
        "u": {
          "A": "6",
          "B": "2",
          "C": "3",
          "D": "1"
        },
        "s": {
          "A": 6,
          "B": 2,
          "C": 3,
          "D": 1
        },
        "c": true
      },
      {
        "q": 15,
        "u": {
          "A": "2",
          "B": "12",
          "C": "1",
          "D": "4"
        },
        "s": {
          "A": 2,
          "B": 12,
          "C": 1,
          "D": 4
        },
        "c": true
      },
      {
        "q": 16,
        "u": {
          "A": "19",
          "B": "4",
          "C": "9",
          "D": "13"
        },
        "s": {
          "A": 19,
          "B": 4,
          "C": 9,
          "D": 13
        },
        "c": true
      },
      {
        "q": 17,
        "u": {
          "A": "9",
          "B": "4",
          "C": "10",
          "D": "12"
        },
        "s": {
          "A": 9,
          "B": 4,
          "C": 10,
          "D": 12
        },
        "c": true
      },
      {
        "q": 18,
        "u": {
          "A": "15",
          "B": "4",
          "C": "8",
          "D": "20"
        },
        "s": {
          "A": 15,
          "B": 4,
          "C": 8,
          "D": 20
        },
        "c": true
      },
      {
        "q": 19,
        "u": {
          "A": "20",
          "B": "16",
          "C": "7",
          "D": "5"
        },
        "s": {
          "A": 20,
          "B": 16,
          "C": 7,
          "D": 5
        },
        "c": true
      },
      {
        "q": 20,
        "u": {
          "A": "9",
          "B": "6",
          "C": "9",
          "D": "17"
        },
        "s": {
          "A": 9,
          "B": 6,
          "C": 9,
          "D": 17
        },
        "c": true
      }
    ]
  },
  {
    "id": "sub-04-kishore-med1",
    "candidateName": "Kishore",
    "difficulty": "Equations – Medium Set 1",
    "difficultyKey": "medium_t1",
    "subtest": "math",
    "questionCount": 20,
    "score": 20,
    "total": 20,
    "percentage": 100,
    "timeTakenSeconds": 520,
    "timeTakenFormatted": "8m 40s",
    "timeLeftFormatted": "16m 20s",
    "submittedAt": "2026-11-19 18:45",
    "status": "Completed",
    "details": [
      {
        "q": 1,
        "u": {
          "A": "7",
          "B": "4",
          "C": "3",
          "D": "undefined"
        },
        "s": {
          "A": 7,
          "B": 4,
          "C": 3
        },
        "c": true
      },
      {
        "q": 2,
        "u": {
          "A": "6",
          "B": "5",
          "C": "2",
          "D": "undefined"
        },
        "s": {
          "A": 6,
          "B": 5,
          "C": 2
        },
        "c": true
      },
      {
        "q": 3,
        "u": {
          "A": "14",
          "B": "12",
          "C": "8",
          "D": "undefined"
        },
        "s": {
          "A": 14,
          "B": 12,
          "C": 8
        },
        "c": true
      },
      {
        "q": 4,
        "u": {
          "A": "12",
          "B": "4",
          "C": "7",
          "D": "undefined"
        },
        "s": {
          "A": 12,
          "B": 4,
          "C": 7
        },
        "c": true
      },
      {
        "q": 5,
        "u": {
          "A": "6",
          "B": "2",
          "C": "6",
          "D": "undefined"
        },
        "s": {
          "A": 6,
          "B": 2,
          "C": 6
        },
        "c": true
      },
      {
        "q": 6,
        "u": {
          "A": "9",
          "B": "4",
          "C": "2",
          "D": "undefined"
        },
        "s": {
          "A": 9,
          "B": 4,
          "C": 2
        },
        "c": true
      },
      {
        "q": 7,
        "u": {
          "A": "4",
          "B": "11",
          "C": "9",
          "D": "undefined"
        },
        "s": {
          "A": 4,
          "B": 11,
          "C": 9
        },
        "c": true
      },
      {
        "q": 8,
        "u": {
          "A": "6",
          "B": "3",
          "C": "7",
          "D": "undefined"
        },
        "s": {
          "A": 6,
          "B": 3,
          "C": 7
        },
        "c": true
      },
      {
        "q": 9,
        "u": {
          "A": "6",
          "B": "3",
          "C": "6",
          "D": "undefined"
        },
        "s": {
          "A": 6,
          "B": 3,
          "C": 6
        },
        "c": true
      },
      {
        "q": 10,
        "u": {
          "A": "8",
          "B": "9",
          "C": "3",
          "D": "undefined"
        },
        "s": {
          "A": 8,
          "B": 9,
          "C": 3
        },
        "c": true
      },
      {
        "q": 11,
        "u": {
          "A": "7",
          "B": "5",
          "C": "6",
          "D": "undefined"
        },
        "s": {
          "A": 7,
          "B": 5,
          "C": 6
        },
        "c": true
      },
      {
        "q": 12,
        "u": {
          "A": "8",
          "B": "6",
          "C": "2",
          "D": "undefined"
        },
        "s": {
          "A": 8,
          "B": 6,
          "C": 2
        },
        "c": true
      },
      {
        "q": 13,
        "u": {
          "A": "18",
          "B": "6",
          "C": "11",
          "D": "undefined"
        },
        "s": {
          "A": 18,
          "B": 6,
          "C": 11
        },
        "c": true
      },
      {
        "q": 14,
        "u": {
          "A": "6",
          "B": "3",
          "C": "5",
          "D": "undefined"
        },
        "s": {
          "A": 6,
          "B": 3,
          "C": 5
        },
        "c": true
      },
      {
        "q": 15,
        "u": {
          "A": "13",
          "B": "6",
          "C": "2",
          "D": "undefined"
        },
        "s": {
          "A": 13,
          "B": 6,
          "C": 2
        },
        "c": true
      },
      {
        "q": 16,
        "u": {
          "A": "14",
          "B": "8",
          "C": "7",
          "D": "undefined"
        },
        "s": {
          "A": 14,
          "B": 8,
          "C": 7
        },
        "c": true
      },
      {
        "q": 17,
        "u": {
          "A": "12",
          "B": "4",
          "C": "11",
          "D": "undefined"
        },
        "s": {
          "A": 12,
          "B": 4,
          "C": 11
        },
        "c": true
      },
      {
        "q": 18,
        "u": {
          "A": "11",
          "B": "4",
          "C": "4",
          "D": "undefined"
        },
        "s": {
          "A": 11,
          "B": 4,
          "C": 4
        },
        "c": true
      },
      {
        "q": 19,
        "u": {
          "A": "5",
          "B": "8",
          "C": "4",
          "D": "undefined"
        },
        "s": {
          "A": 5,
          "B": 8,
          "C": 4
        },
        "c": true
      },
      {
        "q": 20,
        "u": {
          "A": "15",
          "B": "8",
          "C": "2",
          "D": "undefined"
        },
        "s": {
          "A": 15,
          "B": 8,
          "C": 2
        },
        "c": true
      }
    ]
  },
  {
    "id": "sub-05-kaviyan-hard1",
    "candidateName": "Kaviyan",
    "difficulty": "Equations – Hard Set 1",
    "difficultyKey": "hard_t1",
    "subtest": "math",
    "questionCount": 20,
    "score": 17,
    "total": 20,
    "percentage": 85,
    "timeTakenSeconds": 957,
    "timeTakenFormatted": "15m 57s",
    "timeLeftFormatted": "9m 03s",
    "submittedAt": "2026-11-19 17:58",
    "status": "Completed",
    "details": [
      {
        "q": 1,
        "u": {
          "A": "16",
          "B": "10",
          "C": "6",
          "D": "4"
        },
        "s": {
          "A": 16,
          "B": 10,
          "C": 6,
          "D": 4
        },
        "c": true
      },
      {
        "q": 2,
        "u": {
          "A": "8",
          "B": "3",
          "C": "12",
          "D": "12"
        },
        "s": {
          "A": 8,
          "B": 3,
          "C": 12,
          "D": 12
        },
        "c": true
      },
      {
        "q": 3,
        "u": {
          "A": "5",
          "B": "8",
          "C": "13",
          "D": "15"
        },
        "s": {
          "A": 5,
          "B": 8,
          "C": 13,
          "D": 15
        },
        "c": true
      },
      {
        "q": 4,
        "u": {
          "A": "13",
          "B": "7",
          "C": "13",
          "D": "17"
        },
        "s": {
          "A": 13,
          "B": 7,
          "C": 13,
          "D": 17
        },
        "c": true
      },
      {
        "q": 5,
        "u": {
          "A": "7",
          "B": "2",
          "C": "2",
          "D": "6"
        },
        "s": {
          "A": 7,
          "B": 2,
          "C": 2,
          "D": 6
        },
        "c": true
      },
      {
        "q": 6,
        "u": {
          "A": "22",
          "B": "7",
          "C": "14",
          "D": "16"
        },
        "s": {
          "A": 20,
          "B": 7,
          "C": 14,
          "D": 16
        },
        "c": false
      },
      {
        "q": 7,
        "u": {
          "A": "20",
          "B": "15",
          "C": "10",
          "D": "5"
        },
        "s": {
          "A": 20,
          "B": 15,
          "C": 10,
          "D": 5
        },
        "c": true
      },
      {
        "q": 8,
        "u": {
          "A": "11",
          "B": "4",
          "C": "14",
          "D": "13"
        },
        "s": {
          "A": 11,
          "B": 4,
          "C": 14,
          "D": 13
        },
        "c": true
      },
      {
        "q": 9,
        "u": {
          "A": "3",
          "B": "8",
          "C": "4",
          "D": "6"
        },
        "s": {
          "A": 3,
          "B": 8,
          "C": 4,
          "D": 6
        },
        "c": true
      },
      {
        "q": 10,
        "u": {
          "A": "16",
          "B": "5",
          "C": "10",
          "D": "20"
        },
        "s": {
          "A": 16,
          "B": 5,
          "C": 10,
          "D": 20
        },
        "c": true
      },
      {
        "q": 11,
        "u": {
          "A": "11",
          "B": "4",
          "C": "15",
          "D": "16"
        },
        "s": {
          "A": 9,
          "B": 4,
          "C": 15,
          "D": 16
        },
        "c": false
      },
      {
        "q": 12,
        "u": {
          "A": "7",
          "B": "2",
          "C": "6",
          "D": "7"
        },
        "s": {
          "A": 7,
          "B": 2,
          "C": 6,
          "D": 7
        },
        "c": true
      },
      {
        "q": 13,
        "u": {
          "A": "4",
          "B": "3",
          "C": "11",
          "D": "2"
        },
        "s": {
          "A": 4,
          "B": 3,
          "C": 11,
          "D": 2
        },
        "c": true
      },
      {
        "q": 14,
        "u": {
          "A": "6",
          "B": "2",
          "C": "3",
          "D": "1"
        },
        "s": {
          "A": 6,
          "B": 2,
          "C": 3,
          "D": 1
        },
        "c": true
      },
      {
        "q": 15,
        "u": {
          "A": "2",
          "B": "12",
          "C": "1",
          "D": "4"
        },
        "s": {
          "A": 2,
          "B": 12,
          "C": 1,
          "D": 4
        },
        "c": true
      },
      {
        "q": 16,
        "u": {
          "A": "21",
          "B": "4",
          "C": "9",
          "D": "13"
        },
        "s": {
          "A": 19,
          "B": 4,
          "C": 9,
          "D": 13
        },
        "c": false
      },
      {
        "q": 17,
        "u": {
          "A": "9",
          "B": "4",
          "C": "10",
          "D": "12"
        },
        "s": {
          "A": 9,
          "B": 4,
          "C": 10,
          "D": 12
        },
        "c": true
      },
      {
        "q": 18,
        "u": {
          "A": "15",
          "B": "4",
          "C": "8",
          "D": "20"
        },
        "s": {
          "A": 15,
          "B": 4,
          "C": 8,
          "D": 20
        },
        "c": true
      },
      {
        "q": 19,
        "u": {
          "A": "20",
          "B": "16",
          "C": "7",
          "D": "5"
        },
        "s": {
          "A": 20,
          "B": 16,
          "C": 7,
          "D": 5
        },
        "c": true
      },
      {
        "q": 20,
        "u": {
          "A": "9",
          "B": "6",
          "C": "9",
          "D": "17"
        },
        "s": {
          "A": 9,
          "B": 6,
          "C": 9,
          "D": 17
        },
        "c": true
      }
    ]
  },
  {
    "id": "sub-06-sankara-hard1",
    "candidateName": "Sankara",
    "difficulty": "Equations – Hard Set 1",
    "difficultyKey": "hard_t1",
    "subtest": "math",
    "questionCount": 20,
    "score": 19,
    "total": 20,
    "percentage": 95,
    "timeTakenSeconds": 1080,
    "timeTakenFormatted": "18m 00s",
    "timeLeftFormatted": "7m 00s",
    "submittedAt": "2026-11-19 16:37",
    "status": "Completed",
    "details": [
      {
        "q": 1,
        "u": {
          "A": "16",
          "B": "10",
          "C": "6",
          "D": "4"
        },
        "s": {
          "A": 16,
          "B": 10,
          "C": 6,
          "D": 4
        },
        "c": true
      },
      {
        "q": 2,
        "u": {
          "A": "8",
          "B": "3",
          "C": "12",
          "D": "12"
        },
        "s": {
          "A": 8,
          "B": 3,
          "C": 12,
          "D": 12
        },
        "c": true
      },
      {
        "q": 3,
        "u": {
          "A": "5",
          "B": "8",
          "C": "13",
          "D": "15"
        },
        "s": {
          "A": 5,
          "B": 8,
          "C": 13,
          "D": 15
        },
        "c": true
      },
      {
        "q": 4,
        "u": {
          "A": "13",
          "B": "7",
          "C": "13",
          "D": "17"
        },
        "s": {
          "A": 13,
          "B": 7,
          "C": 13,
          "D": 17
        },
        "c": true
      },
      {
        "q": 5,
        "u": {
          "A": "7",
          "B": "2",
          "C": "2",
          "D": "6"
        },
        "s": {
          "A": 7,
          "B": 2,
          "C": 2,
          "D": 6
        },
        "c": true
      },
      {
        "q": 6,
        "u": {
          "A": "20",
          "B": "7",
          "C": "14",
          "D": "16"
        },
        "s": {
          "A": 20,
          "B": 7,
          "C": 14,
          "D": 16
        },
        "c": true
      },
      {
        "q": 7,
        "u": {
          "A": "20",
          "B": "15",
          "C": "10",
          "D": "5"
        },
        "s": {
          "A": 20,
          "B": 15,
          "C": 10,
          "D": 5
        },
        "c": true
      },
      {
        "q": 8,
        "u": {
          "A": "11",
          "B": "4",
          "C": "14",
          "D": "13"
        },
        "s": {
          "A": 11,
          "B": 4,
          "C": 14,
          "D": 13
        },
        "c": true
      },
      {
        "q": 9,
        "u": {
          "A": "3",
          "B": "8",
          "C": "4",
          "D": "6"
        },
        "s": {
          "A": 3,
          "B": 8,
          "C": 4,
          "D": 6
        },
        "c": true
      },
      {
        "q": 10,
        "u": {
          "A": "16",
          "B": "5",
          "C": "10",
          "D": "20"
        },
        "s": {
          "A": 16,
          "B": 5,
          "C": 10,
          "D": 20
        },
        "c": true
      },
      {
        "q": 11,
        "u": {
          "A": "11",
          "B": "4",
          "C": "15",
          "D": "16"
        },
        "s": {
          "A": 9,
          "B": 4,
          "C": 15,
          "D": 16
        },
        "c": false
      },
      {
        "q": 12,
        "u": {
          "A": "7",
          "B": "2",
          "C": "6",
          "D": "7"
        },
        "s": {
          "A": 7,
          "B": 2,
          "C": 6,
          "D": 7
        },
        "c": true
      },
      {
        "q": 13,
        "u": {
          "A": "4",
          "B": "3",
          "C": "11",
          "D": "2"
        },
        "s": {
          "A": 4,
          "B": 3,
          "C": 11,
          "D": 2
        },
        "c": true
      },
      {
        "q": 14,
        "u": {
          "A": "6",
          "B": "2",
          "C": "3",
          "D": "1"
        },
        "s": {
          "A": 6,
          "B": 2,
          "C": 3,
          "D": 1
        },
        "c": true
      },
      {
        "q": 15,
        "u": {
          "A": "2",
          "B": "12",
          "C": "1",
          "D": "4"
        },
        "s": {
          "A": 2,
          "B": 12,
          "C": 1,
          "D": 4
        },
        "c": true
      },
      {
        "q": 16,
        "u": {
          "A": "19",
          "B": "4",
          "C": "9",
          "D": "13"
        },
        "s": {
          "A": 19,
          "B": 4,
          "C": 9,
          "D": 13
        },
        "c": true
      },
      {
        "q": 17,
        "u": {
          "A": "9",
          "B": "4",
          "C": "10",
          "D": "12"
        },
        "s": {
          "A": 9,
          "B": 4,
          "C": 10,
          "D": 12
        },
        "c": true
      },
      {
        "q": 18,
        "u": {
          "A": "15",
          "B": "4",
          "C": "8",
          "D": "20"
        },
        "s": {
          "A": 15,
          "B": 4,
          "C": 8,
          "D": 20
        },
        "c": true
      },
      {
        "q": 19,
        "u": {
          "A": "20",
          "B": "16",
          "C": "7",
          "D": "5"
        },
        "s": {
          "A": 20,
          "B": 16,
          "C": 7,
          "D": 5
        },
        "c": true
      },
      {
        "q": 20,
        "u": {
          "A": "9",
          "B": "6",
          "C": "9",
          "D": "17"
        },
        "s": {
          "A": 9,
          "B": 6,
          "C": 9,
          "D": 17
        },
        "c": true
      }
    ]
  },
  {
    "id": "sub-07-sankara-med1",
    "candidateName": "Sankara",
    "difficulty": "Equations – Medium Set 1",
    "difficultyKey": "medium_t1",
    "subtest": "math",
    "questionCount": 20,
    "score": 20,
    "total": 20,
    "percentage": 100,
    "timeTakenSeconds": 602,
    "timeTakenFormatted": "10m 02s",
    "timeLeftFormatted": "14m 58s",
    "submittedAt": "2026-11-19 16:17",
    "status": "Completed",
    "details": [
      {
        "q": 1,
        "u": {
          "A": "7",
          "B": "4",
          "C": "3",
          "D": "undefined"
        },
        "s": {
          "A": 7,
          "B": 4,
          "C": 3
        },
        "c": true
      },
      {
        "q": 2,
        "u": {
          "A": "6",
          "B": "5",
          "C": "2",
          "D": "undefined"
        },
        "s": {
          "A": 6,
          "B": 5,
          "C": 2
        },
        "c": true
      },
      {
        "q": 3,
        "u": {
          "A": "14",
          "B": "12",
          "C": "8",
          "D": "undefined"
        },
        "s": {
          "A": 14,
          "B": 12,
          "C": 8
        },
        "c": true
      },
      {
        "q": 4,
        "u": {
          "A": "12",
          "B": "4",
          "C": "7",
          "D": "undefined"
        },
        "s": {
          "A": 12,
          "B": 4,
          "C": 7
        },
        "c": true
      },
      {
        "q": 5,
        "u": {
          "A": "6",
          "B": "2",
          "C": "6",
          "D": "undefined"
        },
        "s": {
          "A": 6,
          "B": 2,
          "C": 6
        },
        "c": true
      },
      {
        "q": 6,
        "u": {
          "A": "9",
          "B": "4",
          "C": "2",
          "D": "undefined"
        },
        "s": {
          "A": 9,
          "B": 4,
          "C": 2
        },
        "c": true
      },
      {
        "q": 7,
        "u": {
          "A": "4",
          "B": "11",
          "C": "9",
          "D": "undefined"
        },
        "s": {
          "A": 4,
          "B": 11,
          "C": 9
        },
        "c": true
      },
      {
        "q": 8,
        "u": {
          "A": "6",
          "B": "3",
          "C": "7",
          "D": "undefined"
        },
        "s": {
          "A": 6,
          "B": 3,
          "C": 7
        },
        "c": true
      },
      {
        "q": 9,
        "u": {
          "A": "6",
          "B": "3",
          "C": "6",
          "D": "undefined"
        },
        "s": {
          "A": 6,
          "B": 3,
          "C": 6
        },
        "c": true
      },
      {
        "q": 10,
        "u": {
          "A": "8",
          "B": "9",
          "C": "3",
          "D": "undefined"
        },
        "s": {
          "A": 8,
          "B": 9,
          "C": 3
        },
        "c": true
      },
      {
        "q": 11,
        "u": {
          "A": "7",
          "B": "5",
          "C": "6",
          "D": "undefined"
        },
        "s": {
          "A": 7,
          "B": 5,
          "C": 6
        },
        "c": true
      },
      {
        "q": 12,
        "u": {
          "A": "8",
          "B": "6",
          "C": "2",
          "D": "undefined"
        },
        "s": {
          "A": 8,
          "B": 6,
          "C": 2
        },
        "c": true
      },
      {
        "q": 13,
        "u": {
          "A": "18",
          "B": "6",
          "C": "11",
          "D": "undefined"
        },
        "s": {
          "A": 18,
          "B": 6,
          "C": 11
        },
        "c": true
      },
      {
        "q": 14,
        "u": {
          "A": "6",
          "B": "3",
          "C": "5",
          "D": "undefined"
        },
        "s": {
          "A": 6,
          "B": 3,
          "C": 5
        },
        "c": true
      },
      {
        "q": 15,
        "u": {
          "A": "13",
          "B": "6",
          "C": "2",
          "D": "undefined"
        },
        "s": {
          "A": 13,
          "B": 6,
          "C": 2
        },
        "c": true
      },
      {
        "q": 16,
        "u": {
          "A": "14",
          "B": "8",
          "C": "7",
          "D": "undefined"
        },
        "s": {
          "A": 14,
          "B": 8,
          "C": 7
        },
        "c": true
      },
      {
        "q": 17,
        "u": {
          "A": "12",
          "B": "4",
          "C": "11",
          "D": "undefined"
        },
        "s": {
          "A": 12,
          "B": 4,
          "C": 11
        },
        "c": true
      },
      {
        "q": 18,
        "u": {
          "A": "11",
          "B": "4",
          "C": "4",
          "D": "undefined"
        },
        "s": {
          "A": 11,
          "B": 4,
          "C": 4
        },
        "c": true
      },
      {
        "q": 19,
        "u": {
          "A": "5",
          "B": "8",
          "C": "4",
          "D": "undefined"
        },
        "s": {
          "A": 5,
          "B": 8,
          "C": 4
        },
        "c": true
      },
      {
        "q": 20,
        "u": {
          "A": "15",
          "B": "8",
          "C": "2",
          "D": "undefined"
        },
        "s": {
          "A": 15,
          "B": 8,
          "C": 2
        },
        "c": true
      }
    ]
  },
  {
    "id": "sub-08-kishore-hard1",
    "candidateName": "Kishore",
    "difficulty": "Equations – Hard Set 1",
    "difficultyKey": "hard_t1",
    "subtest": "math",
    "questionCount": 20,
    "score": 17,
    "total": 20,
    "percentage": 85,
    "timeTakenSeconds": 1082,
    "timeTakenFormatted": "18m 02s",
    "timeLeftFormatted": "6m 58s",
    "submittedAt": "2026-11-19 16:15",
    "status": "Completed",
    "details": [
      {
        "q": 1,
        "u": {
          "A": "16",
          "B": "10",
          "C": "6",
          "D": "4"
        },
        "s": {
          "A": 16,
          "B": 10,
          "C": 6,
          "D": 4
        },
        "c": true
      },
      {
        "q": 2,
        "u": {
          "A": "8",
          "B": "3",
          "C": "12",
          "D": "12"
        },
        "s": {
          "A": 8,
          "B": 3,
          "C": 12,
          "D": 12
        },
        "c": true
      },
      {
        "q": 3,
        "u": {
          "A": "5",
          "B": "8",
          "C": "13",
          "D": "15"
        },
        "s": {
          "A": 5,
          "B": 8,
          "C": 13,
          "D": 15
        },
        "c": true
      },
      {
        "q": 4,
        "u": {
          "A": "13",
          "B": "7",
          "C": "13",
          "D": "17"
        },
        "s": {
          "A": 13,
          "B": 7,
          "C": 13,
          "D": 17
        },
        "c": true
      },
      {
        "q": 5,
        "u": {
          "A": "7",
          "B": "2",
          "C": "2",
          "D": "6"
        },
        "s": {
          "A": 7,
          "B": 2,
          "C": 2,
          "D": 6
        },
        "c": true
      },
      {
        "q": 6,
        "u": {
          "A": "22",
          "B": "7",
          "C": "14",
          "D": "16"
        },
        "s": {
          "A": 20,
          "B": 7,
          "C": 14,
          "D": 16
        },
        "c": false
      },
      {
        "q": 7,
        "u": {
          "A": "20",
          "B": "15",
          "C": "10",
          "D": "5"
        },
        "s": {
          "A": 20,
          "B": 15,
          "C": 10,
          "D": 5
        },
        "c": true
      },
      {
        "q": 8,
        "u": {
          "A": "11",
          "B": "4",
          "C": "14",
          "D": "13"
        },
        "s": {
          "A": 11,
          "B": 4,
          "C": 14,
          "D": 13
        },
        "c": true
      },
      {
        "q": 9,
        "u": {
          "A": "3",
          "B": "8",
          "C": "4",
          "D": "6"
        },
        "s": {
          "A": 3,
          "B": 8,
          "C": 4,
          "D": 6
        },
        "c": true
      },
      {
        "q": 10,
        "u": {
          "A": "16",
          "B": "5",
          "C": "10",
          "D": "20"
        },
        "s": {
          "A": 16,
          "B": 5,
          "C": 10,
          "D": 20
        },
        "c": true
      },
      {
        "q": 11,
        "u": {
          "A": "11",
          "B": "4",
          "C": "15",
          "D": "16"
        },
        "s": {
          "A": 9,
          "B": 4,
          "C": 15,
          "D": 16
        },
        "c": false
      },
      {
        "q": 12,
        "u": {
          "A": "7",
          "B": "2",
          "C": "6",
          "D": "7"
        },
        "s": {
          "A": 7,
          "B": 2,
          "C": 6,
          "D": 7
        },
        "c": true
      },
      {
        "q": 13,
        "u": {
          "A": "4",
          "B": "3",
          "C": "11",
          "D": "2"
        },
        "s": {
          "A": 4,
          "B": 3,
          "C": 11,
          "D": 2
        },
        "c": true
      },
      {
        "q": 14,
        "u": {
          "A": "6",
          "B": "2",
          "C": "3",
          "D": "1"
        },
        "s": {
          "A": 6,
          "B": 2,
          "C": 3,
          "D": 1
        },
        "c": true
      },
      {
        "q": 15,
        "u": {
          "A": "2",
          "B": "12",
          "C": "1",
          "D": "4"
        },
        "s": {
          "A": 2,
          "B": 12,
          "C": 1,
          "D": 4
        },
        "c": true
      },
      {
        "q": 16,
        "u": {
          "A": "21",
          "B": "4",
          "C": "9",
          "D": "13"
        },
        "s": {
          "A": 19,
          "B": 4,
          "C": 9,
          "D": 13
        },
        "c": false
      },
      {
        "q": 17,
        "u": {
          "A": "9",
          "B": "4",
          "C": "10",
          "D": "12"
        },
        "s": {
          "A": 9,
          "B": 4,
          "C": 10,
          "D": 12
        },
        "c": true
      },
      {
        "q": 18,
        "u": {
          "A": "15",
          "B": "4",
          "C": "8",
          "D": "20"
        },
        "s": {
          "A": 15,
          "B": 4,
          "C": 8,
          "D": 20
        },
        "c": true
      },
      {
        "q": 19,
        "u": {
          "A": "20",
          "B": "16",
          "C": "7",
          "D": "5"
        },
        "s": {
          "A": 20,
          "B": 16,
          "C": 7,
          "D": 5
        },
        "c": true
      },
      {
        "q": 20,
        "u": {
          "A": "9",
          "B": "6",
          "C": "9",
          "D": "17"
        },
        "s": {
          "A": 9,
          "B": 6,
          "C": 9,
          "D": 17
        },
        "c": true
      }
    ]
  }
];

let localDeletedIds = [];

const server = http.createServer((req, res) => {
  // CORS and Cache Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-cache');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  let parsedUrl = new URL(req.url, `http://${req.headers.host || `localhost:${PORT}`}`);
  let pathname = decodeURIComponent(parsedUrl.pathname);

  // Handle /api/submissions
  if (pathname === '/api/submissions') {
    if (req.method === 'DELETE') {
      const delId = parsedUrl.searchParams.get('id');
      if (delId) {
        localSubmissionsMemory = localSubmissionsMemory.filter(s => s.id !== delId);
        if (!localDeletedIds.includes(delId)) localDeletedIds.push(delId);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, deletedIds: localDeletedIds }));
      return;
    }

    if (req.method === 'POST') {
      const chunks = [];
      req.on('data', chunk => { chunks.push(chunk); });
      req.on('end', () => {
        try {
          const body = Buffer.concat(chunks).toString('utf8');
          const item = JSON.parse(body);
          if (item && item.__delete__ && item.id) {
            localSubmissionsMemory = localSubmissionsMemory.filter(s => s.id !== item.id);
            if (!localDeletedIds.includes(item.id)) localDeletedIds.push(item.id);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, deleted: item.id }));
            return;
          }
          if (item && typeof item === 'object' && !Array.isArray(item) && typeof item.id === 'string' && item.id.trim()) {
            const cleanId = item.id.trim();
            const normalized = Object.assign({}, item, { id: cleanId });
            if (typeof normalized.candidateEmail === 'string') {
              normalized.candidateEmail = normalized.candidateEmail.trim().toLowerCase();
            }
            localDeletedIds = localDeletedIds.filter(id => id !== cleanId);
            localSubmissionsMemory = localSubmissionsMemory.filter(s => s.id !== cleanId);
            localSubmissionsMemory.unshift(normalized);
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, count: localSubmissionsMemory.length }));
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: e.message }));
        }
      });
      return;
    }

    const emailFilter = String(parsedUrl.searchParams.get('email') || '').trim().toLowerCase();
    const visible = emailFilter
      ? localSubmissionsMemory.filter(s => {
          const subEmail = String((s && (s.candidateEmail || s.userEmail || s.email)) || '').trim().toLowerCase();
          return subEmail === emailFilter;
        })
      : localSubmissionsMemory;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ submissions: visible, deletedIds: localDeletedIds }));
    return;
  }

  // Delegate Vercel serverless routes
  const apiRoutes = {
    '/api/orders': './api/orders.js',
    '/api/create-order': './api/create-order.js',
    '/api/verify-payment': './api/verify-payment.js',
    '/api/razorpay-webhook': './api/razorpay-webhook.js',
    '/api/session': './api/session.js',
    '/api/email-auth': './api/email-auth.js',
    '/api/subscribe': './api/subscribe.js',
    '/api/chat': './api/chat.js',
    '/api/transcribe': './api/transcribe.js',
    '/api/tts': './api/tts.js',
    '/api/clara': './api/clara.js'
  };
  if (apiRoutes[pathname]) {
    const chunks = [];
    req.on('data', chunk => { chunks.push(chunk); });
    req.on('end', async () => {
      const rawBody = Buffer.concat(chunks).toString('utf8');
      if (pathname === '/api/razorpay-webhook') {
        req.body = rawBody;
      } else {
        try {
          req.body = rawBody ? JSON.parse(rawBody) : {};
        } catch (e) {
          req.body = rawBody;
        }
      }
      req.query = Object.fromEntries(parsedUrl.searchParams.entries());
      const wrappedRes = {
        _status: 200,
        setHeader: (k, v) => res.setHeader(k, v),
        status(code) { this._status = code; return this; },
        json(obj) {
          res.writeHead(this._status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(obj));
          return this;
        },
        send(data) {
          res.writeHead(this._status);
          res.end(data);
          return this;
        },
        end(data) {
          res.writeHead(this._status);
          res.end(data);
          return this;
        }
      };
      try {
        const handler = require(apiRoutes[pathname]);
        await handler(req, wrappedRes);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message || 'Internal server error' }));
      }
    });
    return;
  }

  if (pathname === '/index' || pathname === '/index.html') {
    res.writeHead(301, { Location: '/' });
    res.end();
    return;
  }

  if (pathname === '/') {
    pathname = '/index.html';
  }

  let filePath = path.resolve(BASE_DIR, '.' + pathname);

  // Security check: ensure path stays inside BASE_DIR and block dotfiles
  const isInsideBase = filePath === BASE_DIR || filePath.startsWith(BASE_DIR + path.sep);
  const hasDotSegment = pathname.split('/').some(seg => seg.startsWith('.') && seg.length > 1);
  if (!isInsideBase || hasDotSegment) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403 Forbidden');
    return;
  }

  const serveFile = (targetPath) => {
    const ext = path.extname(targetPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(targetPath).pipe(res);
  };

  fs.stat(filePath, (err, stats) => {
    if (!err && stats.isFile()) {
      serveFile(filePath);
      return;
    }
    // Clean URL fallback: /dmat -> /dmat.html
    if (!path.extname(filePath)) {
      const htmlPath = `${filePath}.html`;
      if (htmlPath.startsWith(BASE_DIR)) {
        fs.stat(htmlPath, (hErr, hStats) => {
          if (!hErr && hStats.isFile()) {
            serveFile(htmlPath);
            return;
          }
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end(`404 Not Found: ${pathname}`);
        });
        return;
      }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end(`404 Not Found: ${pathname}`);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running at http://localhost:${PORT}/`);
  console.log(`Direct link to dMAT: http://localhost:${PORT}/dmat.html`);
});
