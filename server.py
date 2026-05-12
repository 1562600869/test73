#!/usr/bin/env python3
import http.server
import sqlite3
import json
import os
import random
from urllib.parse import urlparse, parse_qs
from datetime import datetime

PORT = 8080
DB_FILE = 'exam.db'
STATIC_DIR = 'static'

def init_db():
    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS questions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            type TEXT NOT NULL,
            question TEXT NOT NULL,
            options TEXT,
            answer TEXT NOT NULL,
            score INTEGER NOT NULL DEFAULT 10,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS exam_results (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            exam_session_id TEXT UNIQUE,
            total_score INTEGER NOT NULL,
            score INTEGER NOT NULL,
            time_used INTEGER NOT NULL,
            answers TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    conn.commit()
    conn.close()

class ExamHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=STATIC_DIR, **kwargs)
    
    def do_GET(self):
        parsed = urlparse(self.path)
        
        if parsed.path == '/api/questions':
            self.handle_get_questions()
        elif parsed.path == '/api/questions/random':
            self.handle_get_random_questions()
        elif parsed.path == '/api/results':
            self.handle_get_results()
        else:
            super().do_GET()
    
    def do_POST(self):
        parsed = urlparse(self.path)
        
        if parsed.path == '/api/questions':
            self.handle_add_question()
        elif parsed.path == '/api/submit':
            self.handle_submit_exam()
        else:
            self.send_error(404)
    
    def do_PUT(self):
        parsed = urlparse(self.path)
        
        if parsed.path.startswith('/api/questions/'):
            self.handle_update_question()
        else:
            self.send_error(404)
    
    def do_DELETE(self):
        parsed = urlparse(self.path)
        
        if parsed.path.startswith('/api/questions/'):
            self.handle_delete_question()
        else:
            self.send_error(404)
    
    def handle_get_questions(self):
        conn = sqlite3.connect(DB_FILE)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute('SELECT * FROM questions ORDER BY created_at DESC')
        questions = [dict(row) for row in cursor.fetchall()]
        conn.close()
        
        for q in questions:
            if q['options']:
                q['options'] = json.loads(q['options'])
        
        self.send_json(questions)
    
    def handle_get_random_questions(self):
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)
        count = int(params.get('count', [10])[0])
        
        conn = sqlite3.connect(DB_FILE)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute('SELECT * FROM questions')
        questions = [dict(row) for row in cursor.fetchall()]
        conn.close()
        
        for q in questions:
            if q['options']:
                q['options'] = json.loads(q['options'])
        
        if len(questions) > count:
            questions = random.sample(questions, count)
        
        self.send_json(questions)
    
    def handle_add_question(self):
        data = self.get_json_data()
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO questions (type, question, options, answer, score)
            VALUES (?, ?, ?, ?, ?)
        ''', (
            data['type'],
            data['question'],
            json.dumps(data.get('options', [])),
            data['answer'],
            data.get('score', 10)
        ))
        conn.commit()
        question_id = cursor.lastrowid
        conn.close()
        
        self.send_json({'id': question_id, 'success': True})
    
    def handle_update_question(self):
        question_id = int(self.path.split('/')[-1])
        data = self.get_json_data()
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute('''
            UPDATE questions SET type=?, question=?, options=?, answer=?, score=?
            WHERE id=?
        ''', (
            data['type'],
            data['question'],
            json.dumps(data.get('options', [])),
            data['answer'],
            data.get('score', 10),
            question_id
        ))
        conn.commit()
        conn.close()
        
        self.send_json({'success': True})
    
    def handle_delete_question(self):
        question_id = int(self.path.split('/')[-1])
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute('DELETE FROM questions WHERE id=?', (question_id,))
        conn.commit()
        conn.close()
        
        self.send_json({'success': True})
    
    def handle_submit_exam(self):
        data = self.get_json_data()
        exam_session_id = data.get('exam_session_id')
        answers = data['answers']
        time_used = data['time_used']
        
        conn = sqlite3.connect(DB_FILE)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        
        if exam_session_id:
            cursor.execute('SELECT * FROM exam_results WHERE exam_session_id = ?', (exam_session_id,))
            existing = cursor.fetchone()
            if existing:
                existing = dict(existing)
                conn.close()
                self.send_json({
                    'id': existing['id'],
                    'total_score': existing['total_score'],
                    'score': existing['score'],
                    'time_used': existing['time_used'],
                    'results': json.loads(existing['answers'])
                })
                return
        
        def sort_answer(answer):
            if not answer:
                return answer
            parts = [p.strip() for p in answer.split(',')]
            parts.sort()
            return ','.join(parts)
        
        total_score = 0
        score = 0
        results = []
        
        for ans in answers:
            cursor.execute('SELECT * FROM questions WHERE id=?', (ans['question_id'],))
            q = dict(cursor.fetchone())
            total_score += q['score']
            
            user_answer = ans['answer']
            correct_answer = q['answer']
            
            if q['type'] == 'multiple':
                is_correct = sort_answer(user_answer) == sort_answer(correct_answer)
            else:
                is_correct = user_answer == correct_answer
            
            if is_correct:
                score += q['score']
            
            results.append({
                'question_id': q['id'],
                'question': q['question'],
                'type': q['type'],
                'options': json.loads(q['options']) if q['options'] else None,
                'user_answer': user_answer,
                'correct_answer': correct_answer,
                'is_correct': is_correct,
                'score': q['score']
            })
        
        cursor.execute('''
            INSERT INTO exam_results (exam_session_id, total_score, score, time_used, answers)
            VALUES (?, ?, ?, ?, ?)
        ''', (exam_session_id, total_score, score, time_used, json.dumps(results)))
        result_id = cursor.lastrowid
        conn.commit()
        conn.close()
        
        self.send_json({
            'id': result_id,
            'total_score': total_score,
            'score': score,
            'time_used': time_used,
            'results': results
        })
    
    def handle_get_results(self):
        conn = sqlite3.connect(DB_FILE)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute('SELECT * FROM exam_results ORDER BY created_at DESC')
        results = [dict(row) for row in cursor.fetchall()]
        conn.close()
        
        for r in results:
            r['answers'] = json.loads(r['answers'])
        
        self.send_json(results)
    
    def get_json_data(self):
        content_length = int(self.headers['Content-Length'])
        return json.loads(self.rfile.read(content_length))
    
    def send_json(self, data):
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode())
    
    def send_error(self, code, message=None):
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps({'error': message or 'Error'}).encode())

if __name__ == '__main__':
    init_db()
    
    if not os.path.exists(STATIC_DIR):
        os.makedirs(STATIC_DIR)
    
    server = http.server.HTTPServer(('localhost', PORT), ExamHandler)
    print(f'Server running at http://localhost:{PORT}')
    server.serve_forever()
