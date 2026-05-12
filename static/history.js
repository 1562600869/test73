const historyList = document.getElementById('historyList');
const detailModal = document.getElementById('detailModal');
const detailContent = document.getElementById('detailContent');

document.addEventListener('DOMContentLoaded', () => {
    loadHistory();
    
    document.querySelectorAll('.close').forEach(btn => {
        btn.addEventListener('click', closeModal);
    });
    
    detailModal.addEventListener('click', (e) => {
        if (e.target === detailModal) closeModal();
    });
});

async function loadHistory() {
    try {
        const res = await fetch('/api/results');
        const results = await res.json();
        renderHistory(results);
    } catch (err) {
        console.error('加载历史记录失败:', err);
    }
}

function renderHistory(results) {
    if (results.length === 0) {
        historyList.innerHTML = `
            <div class="empty-state">
                <p>暂无考试记录</p>
            </div>
        `;
        return;
    }
    
    historyList.innerHTML = results.map((r, index) => {
        const date = new Date(r.created_at).toLocaleString('zh-CN');
        const minutes = Math.floor(r.time_used / 60);
        const seconds = r.time_used % 60;
        const accuracy = Math.round((r.score / r.total_score) * 100);
        
        return `
            <div class="history-item" onclick="showDetail(${index})" style="cursor: pointer;">
                <div class="history-info">
                    <h4>第 ${results.length - index} 次考试</h4>
                    <p>${date}</p>
                    <p style="margin-top: 5px;">
                        共 ${r.answers.length} 题 · 
                        用时 ${minutes}:${seconds.toString().padStart(2, '0')} · 
                        正确率 ${accuracy}%
                    </p>
                </div>
                <div class="history-score">
                    <div class="score">${r.score} / ${r.total_score}</div>
                </div>
            </div>
        `;
    }).join('');
    
    window.historyData = results;
}

function showDetail(index) {
    const result = window.historyData[index];
    const correctCount = result.answers.filter(a => a.is_correct).length;
    const minutes = Math.floor(result.time_used / 60);
    const seconds = result.time_used % 60;
    
    detailContent.innerHTML = `
        <div style="text-align: center; margin-bottom: 30px;">
            <div style="font-size: 3rem; font-weight: bold; color: #007bff; margin-bottom: 10px;">
                ${result.score} / ${result.total_score}
            </div>
            <div style="display: flex; justify-content: center; gap: 40px; color: #666;">
                <div>正确：${correctCount} 题</div>
                <div>错误：${result.answers.length - correctCount} 题</div>
                <div>用时：${minutes}:${seconds.toString().padStart(2, '0')}</div>
            </div>
        </div>
        
        <h4 style="margin-bottom: 20px;">答题详情</h4>
        
        ${result.answers.map((a, i) => `
            <div class="review-item ${a.is_correct ? 'correct' : 'incorrect'}" style="margin-bottom: 15px;">
                <div class="review-question">第 ${i + 1} 题：${a.question}</div>
                ${a.options ? `
                    <ol style="margin: 10px 0 10px 30px; color: #666; font-size: 0.9rem;">
                        ${a.options.map(opt => `<li>${opt}</li>`).join('')}
                    </ol>
                ` : ''}
                <div class="review-answer">
                    <span class="your-answer">你的答案：${a.user_answer || '未作答'}</span>
                    <span class="correct-answer">正确答案：${a.correct_answer}</span>
                </div>
            </div>
        `).join('')}
    `;
    
    detailModal.classList.add('active');
}

function closeModal() {
    detailModal.classList.remove('active');
}

window.showDetail = showDetail;
