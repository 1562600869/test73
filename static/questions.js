const questionList = document.getElementById('questionList');
const questionModal = document.getElementById('questionModal');
const questionForm = document.getElementById('questionForm');
const modalTitle = document.getElementById('modalTitle');
const questionType = document.getElementById('questionType');
const optionsGroup = document.getElementById('optionsGroup');

let editingId = null;

document.addEventListener('DOMContentLoaded', () => {
    loadQuestions();
    setupEventListeners();
});

function setupEventListeners() {
    document.getElementById('addQuestionBtn').addEventListener('click', openAddModal);
    
    document.querySelectorAll('.close').forEach(btn => {
        btn.addEventListener('click', closeModal);
    });
    
    questionModal.addEventListener('click', (e) => {
        if (e.target === questionModal) closeModal();
    });
    
    questionType.addEventListener('change', toggleOptions);
    
    questionForm.addEventListener('submit', handleSubmit);
}

async function loadQuestions() {
    try {
        const res = await fetch('/api/questions');
        const questions = await res.json();
        renderQuestions(questions);
    } catch (err) {
        console.error('加载题目失败:', err);
    }
}

function renderQuestions(questions) {
    if (questions.length === 0) {
        questionList.innerHTML = `
            <div class="empty-state">
                <p>暂无题目，点击上方按钮添加</p>
            </div>
        `;
        return;
    }
    
    const typeLabels = {
        single: '单选题',
        multiple: '多选题',
        judge: '判断题'
    };
    
    questionList.innerHTML = questions.map(q => `
        <div class="question-item" data-id="${q.id}">
            <div class="question-header">
                <span class="question-type">${typeLabels[q.type]} · ${q.score}分</span>
                <div class="question-actions">
                    <button class="btn btn-sm btn-secondary" onclick="editQuestion(${q.id})">编辑</button>
                    <button class="btn btn-sm btn-danger" onclick="deleteQuestion(${q.id})">删除</button>
                </div>
            </div>
            <div class="question-text">${q.question}</div>
            ${q.options && q.options.length ? `
                <ol class="question-options">
                    ${q.options.map(opt => `<li>${opt}</li>`).join('')}
                </ol>
            ` : ''}
            <div style="margin-top: 10px; color: #28a745; font-size: 0.9rem;">
                正确答案：${q.answer}
            </div>
        </div>
    `).join('');
}

function openAddModal() {
    editingId = null;
    modalTitle.textContent = '添加题目';
    questionForm.reset();
    document.getElementById('questionId').value = '';
    toggleOptions();
    questionModal.classList.add('active');
}

async function editQuestion(id) {
    try {
        const res = await fetch('/api/questions');
        const questions = await res.json();
        const q = questions.find(x => x.id === id);
        
        if (!q) return;
        
        editingId = id;
        modalTitle.textContent = '编辑题目';
        document.getElementById('questionId').value = id;
        document.getElementById('questionType').value = q.type;
        document.getElementById('questionText').value = q.question;
        document.getElementById('questionOptions').value = q.options ? q.options.join('\n') : '';
        document.getElementById('questionAnswer').value = q.answer;
        document.getElementById('questionScore').value = q.score;
        
        toggleOptions();
        questionModal.classList.add('active');
    } catch (err) {
        console.error('加载题目失败:', err);
    }
}

async function deleteQuestion(id) {
    if (!confirm('确定要删除这道题吗？')) return;
    
    try {
        await fetch(`/api/questions/${id}`, { method: 'DELETE' });
        loadQuestions();
    } catch (err) {
        console.error('删除失败:', err);
    }
}

function closeModal() {
    questionModal.classList.remove('active');
}

function toggleOptions() {
    optionsGroup.style.display = questionType.value === 'judge' ? 'none' : 'block';
}

async function handleSubmit(e) {
    e.preventDefault();
    
    const type = document.getElementById('questionType').value;
    const question = document.getElementById('questionText').value.trim();
    const optionsText = document.getElementById('questionOptions').value.trim();
    const answer = document.getElementById('questionAnswer').value.trim();
    const score = parseInt(document.getElementById('questionScore').value);
    
    let options = [];
    if (type !== 'judge' && optionsText) {
        options = optionsText.split('\n').filter(opt => opt.trim());
    }
    
    const data = { type, question, options, answer, score };
    
    try {
        if (editingId) {
            await fetch(`/api/questions/${editingId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
        } else {
            await fetch('/api/questions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
        }
        
        closeModal();
        loadQuestions();
    } catch (err) {
        console.error('保存失败:', err);
    }
}
