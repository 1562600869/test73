let questions = [];
let currentIndex = 0;
let answers = {};
let timerInterval = null;
let timeRemaining = 0;
let startTime = 0;
let tabSwitchCount = 0;
let examActive = false;
let isSubmitting = false;
let examSessionId = null;

const startExamSection = document.getElementById('startExamSection');
const examSection = document.getElementById('examSection');
const resultSection = document.getElementById('resultSection');
const questionText = document.getElementById('questionText');
const optionsContainer = document.getElementById('optionsContainer');
const timerEl = document.getElementById('timer');
const questionNav = document.getElementById('questionNav');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const submitBtn = document.getElementById('submitBtn');
const tabSwitchWarning = document.getElementById('tabSwitchWarning');
const switchCountEl = document.getElementById('switchCount');
const reviewBtn = document.getElementById('reviewBtn');
const answerReview = document.getElementById('answerReview');

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('startExamBtn').addEventListener('click', startExam);
    prevBtn.addEventListener('click', () => navigateQuestion(-1));
    nextBtn.addEventListener('click', () => navigateQuestion(1));
    submitBtn.addEventListener('click', submitExam);
    reviewBtn.addEventListener('click', toggleReview);
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
});

async function startExam() {
    const count = parseInt(document.getElementById('questionCount').value);
    const duration = parseInt(document.getElementById('examDuration').value);
    
    try {
        const res = await fetch(`/api/questions/random?count=${count}`);
        questions = await res.json();
        
        if (questions.length === 0) {
            alert('题库中没有题目，请先添加题目！');
            return;
        }
        
        currentIndex = 0;
        answers = {};
        timeRemaining = duration * 60;
        startTime = Date.now();
        tabSwitchCount = 0;
        examActive = true;
        isSubmitting = false;
        examSessionId = Date.now().toString() + Math.random().toString(36).substr(2, 9);
        
        document.getElementById('totalQuestions').textContent = questions.length;
        
        startExamSection.style.display = 'none';
        examSection.style.display = 'block';
        resultSection.style.display = 'none';
        
        renderQuestionNav();
        renderCurrentQuestion();
        startTimer();
        tabSwitchWarning.style.display = 'none';
        
    } catch (err) {
        console.error('开始考试失败:', err);
    }
}

function renderQuestionNav() {
    questionNav.innerHTML = questions.map((_, i) => `
        <button class="nav-dot ${i === currentIndex ? 'active' : ''} ${answers[i] !== undefined ? 'answered' : ''}" 
                onclick="goToQuestion(${i})">${i + 1}</button>
    `).join('');
}

function goToQuestion(index) {
    saveCurrentAnswer();
    currentIndex = index;
    renderCurrentQuestion();
    renderQuestionNav();
}

function renderCurrentQuestion() {
    const q = questions[currentIndex];
    document.getElementById('currentQuestionNum').textContent = currentIndex + 1;
    questionText.textContent = q.question;
    
    let inputType = q.type === 'multiple' ? 'checkbox' : 'radio';
    let name = `question_${currentIndex}`;
    
    const currentAnswer = answers[currentIndex];
    const selectedAnswers = currentAnswer ? currentAnswer.split(',').map(a => a.trim()) : [];
    
    if (q.type === 'judge') {
        optionsContainer.innerHTML = `
            <label class="option-item ${selectedAnswers.includes('对') ? 'selected' : ''}">
                <input type="${inputType}" name="${name}" value="对" ${selectedAnswers.includes('对') ? 'checked' : ''}>
                <span>对</span>
            </label>
            <label class="option-item ${selectedAnswers.includes('错') ? 'selected' : ''}">
                <input type="${inputType}" name="${name}" value="错" ${selectedAnswers.includes('错') ? 'checked' : ''}>
                <span>错</span>
            </label>
        `;
    } else {
        optionsContainer.innerHTML = q.options.map((opt, i) => {
            const optValue = String.fromCharCode(65 + i);
            return `
                <label class="option-item ${selectedAnswers.includes(optValue) ? 'selected' : ''}">
                    <input type="${inputType}" name="${name}" value="${optValue}" ${selectedAnswers.includes(optValue) ? 'checked' : ''}>
                    <span>${opt}</span>
                </label>
            `;
        }).join('');
    }
    
    optionsContainer.querySelectorAll('input').forEach(input => {
        input.addEventListener('change', () => {
            optionsContainer.querySelectorAll('.option-item').forEach(item => {
                item.classList.remove('selected');
            });
            optionsContainer.querySelectorAll('input:checked').forEach(checked => {
                checked.closest('.option-item').classList.add('selected');
            });
        });
        
        input.addEventListener('click', (e) => {
            if (inputType === 'radio' && input.checked) {
                optionsContainer.querySelectorAll(`input[name="${name}"]`).forEach(inp => {
                    inp.checked = false;
                    inp.closest('.option-item').classList.remove('selected');
                });
                input.checked = true;
                input.closest('.option-item').classList.add('selected');
            }
        });
    });
    
    prevBtn.disabled = currentIndex === 0;
    nextBtn.textContent = currentIndex === questions.length - 1 ? '已到最后一题' : '下一题';
}

function saveCurrentAnswer() {
    const inputs = optionsContainer.querySelectorAll('input:checked');
    if (inputs.length > 0) {
        const values = Array.from(inputs).map(i => i.value).sort().join(',');
        answers[currentIndex] = values;
    } else {
        delete answers[currentIndex];
    }
}

function navigateQuestion(direction) {
    saveCurrentAnswer();
    const newIndex = currentIndex + direction;
    if (newIndex >= 0 && newIndex < questions.length) {
        currentIndex = newIndex;
        renderCurrentQuestion();
        renderQuestionNav();
    }
}

function startTimer() {
    updateTimerDisplay();
    timerInterval = setInterval(() => {
        timeRemaining--;
        updateTimerDisplay();
        if (timeRemaining <= 0) {
            submitExam();
        }
    }, 1000);
}

function updateTimerDisplay() {
    const minutes = Math.floor(timeRemaining / 60);
    const seconds = timeRemaining % 60;
    timerEl.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    
    if (timeRemaining <= 60) {
        timerEl.style.background = '#dc3545';
        timerEl.style.color = 'white';
    } else if (timeRemaining <= 300) {
        timerEl.style.background = '#ffc107';
        timerEl.style.color = '#333';
    }
}

function handleVisibilityChange() {
    if (!examActive) return;
    
    if (document.hidden && !document.hasFocus()) {
        tabSwitchCount++;
        tabSwitchWarning.style.display = 'block';
        switchCountEl.textContent = tabSwitchCount;
        
        showTabSwitchWarning();
        
        if (tabSwitchCount >= 3) {
            submitExam();
        }
    }
}

function showTabSwitchWarning() {
    let warning = document.createElement('div');
    warning.className = 'tab-switch-warning';
    warning.textContent = `警告：切换标签页 ${tabSwitchCount}/3，超过3次将自动交卷！`;
    document.body.appendChild(warning);
    
    setTimeout(() => warning.remove(), 3000);
}

async function submitExam() {
    if (!examActive || isSubmitting) return;
    
    isSubmitting = true;
    saveCurrentAnswer();
    clearInterval(timerInterval);
    examActive = false;
    
    const timeUsed = Math.floor((Date.now() - startTime) / 1000);
    
    const answersArray = Object.entries(answers).map(([index, answer]) => ({
        question_id: questions[parseInt(index)].id,
        answer: answer
    }));
    
    try {
        const res = await fetch('/api/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                exam_session_id: examSessionId,
                answers: answersArray, 
                time_used: timeUsed 
            })
        });
        
        const result = await res.json();
        showResult(result);
    } catch (err) {
        console.error('提交失败:', err);
        isSubmitting = false;
    }
}

function showResult(result) {
    examSection.style.display = 'none';
    resultSection.style.display = 'block';
    
    document.getElementById('score').textContent = result.score;
    document.getElementById('totalScore').textContent = result.total_score;
    
    const correctCount = result.results.filter(r => r.is_correct).length;
    document.getElementById('correctCount').textContent = correctCount;
    
    const minutes = Math.floor(result.time_used / 60);
    const seconds = result.time_used % 60;
    document.getElementById('timeUsed').textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
    
    const accuracy = Math.round((correctCount / result.results.length) * 100);
    document.getElementById('accuracy').textContent = `${accuracy}%`;
    
    const reviewContent = document.getElementById('reviewContent');
    reviewContent.innerHTML = result.results.map((r, i) => `
        <div class="review-item ${r.is_correct ? 'correct' : 'incorrect'}">
            <div class="review-question">第 ${i + 1} 题：${r.question}</div>
            <div class="review-answer">
                <span class="your-answer">你的答案：${r.user_answer || '未作答'}</span>
                <span class="correct-answer">正确答案：${r.correct_answer}</span>
            </div>
        </div>
    `).join('');
}

function toggleReview() {
    if (answerReview.style.display === 'none') {
        answerReview.style.display = 'block';
        reviewBtn.textContent = '收起答案解析';
    } else {
        answerReview.style.display = 'none';
        reviewBtn.textContent = '查看答案解析';
    }
}

window.goToQuestion = goToQuestion;
