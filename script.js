class FitnessTracker {
    constructor() {
        this.currentDate = new Date();
        this.checkinData = {};
        this.db = null;
        this.init();
    }

    init() {
        this.initDatabase().then(() => {
            return this.loadData();
        }).then(() => {
            this.renderCalendar();
            this.updateStats();
            this.bindEvents();
        });
    }

    initDatabase() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open('FitnessTrackerDB', 1);

            request.onerror = (event) => {
                console.error('IndexedDB error:', event.target.error);
                reject(event.target.error);
            };

            request.onsuccess = (event) => {
                this.db = event.target.result;
                resolve();
            };

            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains('checkins')) {
                    db.createObjectStore('checkins', { keyPath: 'date' });
                }
            };
        });
    }

    loadData() {
        return new Promise((resolve) => {
            // 优先从IndexedDB加载
            if (this.db) {
                const transaction = this.db.transaction(['checkins'], 'readonly');
                const store = transaction.objectStore('checkins');
                const request = store.getAll();

                request.onsuccess = (event) => {
                    const checkins = event.target.result;
                    this.checkinData = {};
                    checkins.forEach(checkin => {
                        this.checkinData[checkin.date] = checkin;
                    });
                    resolve();
                };

                request.onerror = () => {
                    // 如果IndexedDB加载失败，从localStorage加载
                    const saved = localStorage.getItem('fitnessCheckins');
                    this.checkinData = saved ? JSON.parse(saved) : {};
                    resolve();
                };
            } else {
                // 如果IndexedDB未初始化，从localStorage加载
                const saved = localStorage.getItem('fitnessCheckins');
                this.checkinData = saved ? JSON.parse(saved) : {};
                resolve();
            }
        });
    }

    saveData() {
        // 保存到IndexedDB
        if (this.db) {
            const transaction = this.db.transaction(['checkins'], 'readwrite');
            const store = transaction.objectStore('checkins');

            for (const dateKey in this.checkinData) {
                const checkin = this.checkinData[dateKey];
                checkin.date = dateKey;
                store.put(checkin);
            }

            transaction.oncomplete = () => {
                // 同时备份到localStorage
                localStorage.setItem('fitnessCheckins', JSON.stringify(this.checkinData));
            };
        } else {
            // 如果IndexedDB未初始化，只保存到localStorage
            localStorage.setItem('fitnessCheckins', JSON.stringify(this.checkinData));
        }
    }

    renderCalendar() {
        const year = this.currentDate.getFullYear();
        const month = this.currentDate.getMonth();
        
        document.getElementById('currentMonth').textContent = `${year}年${month + 1}月`;
        
        const calendarGrid = document.getElementById('calendarGrid');
        calendarGrid.innerHTML = '';
        
        const firstDay = new Date(year, month, 1);
        const lastDay = new Date(year, month + 1, 0);
        const startDate = new Date(firstDay);
        startDate.setDate(startDate.getDate() - firstDay.getDay());
        
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        for (let i = 0; i < 42; i++) {
            const date = new Date(startDate);
            date.setDate(startDate.getDate() + i);
            
            const dayElement = document.createElement('div');
            dayElement.classList.add('day');
            dayElement.textContent = date.getDate();
            
            const dateKey = this.formatDate(date);
            const isCurrentMonth = date.getMonth() === month;
            
            if (!isCurrentMonth) {
                dayElement.classList.add('other-month');
            }
            
            if (dateKey === this.formatDate(today)) {
                dayElement.classList.add('today');
            }
            
            if (this.checkinData[dateKey]) {
                const checkin = this.checkinData[dateKey];
                if (checkin.isCompensate) {
                    dayElement.classList.add('compensate');
                } else {
                    dayElement.classList.add('checked');
                }
            }
            
            dayElement.addEventListener('click', () => {
                const dateKey = this.formatDate(date);
                const today = this.formatDate(new Date());
                
                if (dateKey === today) {
                    this.openCheckinModal(date);
                } else if (this.checkinData[dateKey]) {
                    this.showCheckinInfo(dateKey);
                }
            });
            
            calendarGrid.appendChild(dayElement);
        }
    }

    openCheckinModal(date) {
        const modal = document.getElementById('checkinModal');
        const checkinDate = document.getElementById('checkinDate');
        const dateKey = this.formatDate(date);
        
        checkinDate.value = dateKey;
        
        const existingCheckin = this.checkinData[dateKey];
        if (existingCheckin) {
            document.getElementById('exerciseType').value = existingCheckin.exerciseType || '';
            document.getElementById('duration').value = existingCheckin.duration || '';
            document.getElementById('calories').value = existingCheckin.calories || '';
            document.getElementById('sets').value = existingCheckin.sets || '';
            document.getElementById('feeling').value = existingCheckin.feeling || '';
        } else {
            document.getElementById('exerciseType').value = '';
            document.getElementById('duration').value = '';
            document.getElementById('calories').value = '';
            document.getElementById('sets').value = '';
            document.getElementById('feeling').value = '';
        }
        
        modal.classList.add('active');
    }

    closeCheckinModal() {
        document.getElementById('checkinModal').classList.remove('active');
    }

    showCheckinInfo(dateKey) {
        const checkin = this.checkinData[dateKey];
        if (!checkin) return;
        
        const modal = document.getElementById('checkinModal');
        const modalHeader = modal.querySelector('.modal-header h3');
        const form = document.getElementById('checkinForm');
        const submitBtn = document.querySelector('.submit-btn');
        
        // 更改模态框标题
        modalHeader.textContent = '打卡详情';
        
        // 填充数据
        document.getElementById('checkinDate').value = dateKey;
        document.getElementById('exerciseType').value = checkin.exerciseType || '';
        document.getElementById('duration').value = checkin.duration || '';
        document.getElementById('calories').value = checkin.calories || '';
        document.getElementById('sets').value = checkin.sets || '';
        document.getElementById('feeling').value = checkin.feeling || '';
        
        // 禁用所有表单元素
        const formElements = form.querySelectorAll('input, select, textarea');
        formElements.forEach(element => {
            element.disabled = true;
        });
        
        // 隐藏提交按钮
        submitBtn.style.display = 'none';
        
        // 显示模态框
        modal.classList.add('active');
        
        // 重新绑定关闭按钮事件，确保能关闭
        document.getElementById('closeModal').onclick = () => {
            this.closeCheckinModal();
            // 恢复表单状态
            setTimeout(() => {
                modalHeader.textContent = '打卡记录';
                submitBtn.style.display = 'block';
                formElements.forEach(element => {
                    element.disabled = false;
                });
            }, 300);
        };
        
        // 点击模态框外部关闭
        modal.onclick = (e) => {
            if (e.target === modal) {
                this.closeCheckinModal();
                // 恢复表单状态
                setTimeout(() => {
                    modalHeader.textContent = '打卡记录';
                    submitBtn.style.display = 'block';
                    formElements.forEach(element => {
                        element.disabled = false;
                    });
                }, 300);
            }
        };
    }

    handleCheckinSubmit(e) {
        e.preventDefault();
        
        const dateKey = document.getElementById('checkinDate').value;
        const today = this.formatDate(new Date());
        const isCompensate = dateKey < today;
        
        const checkinData = {
            exerciseType: document.getElementById('exerciseType').value,
            duration: parseInt(document.getElementById('duration').value) || 0,
            calories: parseInt(document.getElementById('calories').value) || 0,
            sets: document.getElementById('sets').value,
            feeling: document.getElementById('feeling').value,
            timestamp: Date.now(),
            isCompensate: isCompensate
        };
        
        this.checkinData[dateKey] = checkinData;
        this.saveData();
        this.renderCalendar();
        this.updateStats();
        this.closeCheckinModal();
    }

    updateStats() {
        const stats = this.calculateStats();
        
        document.getElementById('totalDays').textContent = stats.totalDays;
        document.getElementById('consecutiveDays').textContent = stats.consecutiveDays;
        document.getElementById('monthlyRate').textContent = stats.monthlyRate + '%';
        document.getElementById('totalTime').textContent = stats.totalTime + 'h';
    }

    calculateStats() {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        let totalDays = 0;
        let totalTime = 0;
        let consecutiveDays = 0;
        let monthlyCheckins = 0;
        
        const currentMonth = today.getMonth();
        const currentYear = today.getFullYear();
        const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
        
        for (const dateKey in this.checkinData) {
            const checkin = this.checkinData[dateKey];
            totalDays++;
            totalTime += checkin.duration || 0;
            
            const checkinDate = new Date(dateKey);
            if (checkinDate.getMonth() === currentMonth && checkinDate.getFullYear() === currentYear) {
                monthlyCheckins++;
            }
        }
        
        let checkDate = new Date(today);
        while (true) {
            const dateKey = this.formatDate(checkDate);
            if (this.checkinData[dateKey]) {
                consecutiveDays++;
                checkDate.setDate(checkDate.getDate() - 1);
            } else {
                break;
            }
        }
        
        const monthlyRate = Math.round((monthlyCheckins / daysInMonth) * 100);
        
        return {
            totalDays,
            consecutiveDays,
            monthlyRate,
            totalTime: Math.round(totalTime / 60)
        };
    }

    formatDate(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    changeMonth(direction) {
        this.currentDate.setMonth(this.currentDate.getMonth() + direction);
        this.renderCalendar();
    }

    bindEvents() {
        // 为按钮添加点击和触摸事件
        const bindTouchEvent = (element, callback) => {
            if (element) {
                element.addEventListener('click', callback);
                element.addEventListener('touchstart', (e) => {
                    e.preventDefault();
                    callback(e);
                });
            }
        };
        
        bindTouchEvent(document.getElementById('prevMonth'), () => {
            this.changeMonth(-1);
        });
        
        bindTouchEvent(document.getElementById('nextMonth'), () => {
            this.changeMonth(1);
        });
        
        bindTouchEvent(document.getElementById('closeModal'), () => {
            this.closeCheckinModal();
        });
        
        document.getElementById('checkinForm').addEventListener('submit', (e) => {
            this.handleCheckinSubmit(e);
        });
        
        document.getElementById('checkinModal').addEventListener('click', (e) => {
            if (e.target === document.getElementById('checkinModal')) {
                this.closeCheckinModal();
            }
        });
        
        // 为日历日期添加触摸事件
        const calendarGrid = document.getElementById('calendarGrid');
        if (calendarGrid) {
            calendarGrid.addEventListener('touchstart', (e) => {
                const dayElement = e.target.closest('.day');
                if (dayElement) {
                    e.preventDefault();
                    // 触发点击事件
                    dayElement.click();
                }
            });
        }
        
        // 为拍照按钮添加事件
        bindTouchEvent(document.getElementById('takePhoto'), () => {
            this.takePhotoForFoodAnalysis();
        });
    }

    takePhotoForFoodAnalysis() {
        const foodResult = document.getElementById('foodResult');
        foodResult.textContent = '准备拍照...';
        foodResult.className = 'food-result loading';
        
        // 检查是否支持摄像头
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            foodResult.textContent = '抱歉，您的设备不支持摄像头功能';
            foodResult.className = 'food-result error';
            return;
        }
        
        // 请求摄像头权限
        navigator.mediaDevices.getUserMedia({ video: true })
            .then(stream => {
                // 创建摄像头预览模态框
                this.createCameraModal(stream);
            })
            .catch(err => {
                foodResult.textContent = '无法访问摄像头，请检查权限设置';
                foodResult.className = 'food-result error';
                console.error('摄像头访问错误:', err);
            });
    }

    createCameraModal(stream) {
        // 创建摄像头模态框
        const cameraModal = document.createElement('div');
        cameraModal.className = 'modal active';
        cameraModal.id = 'cameraModal';
        
        cameraModal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>拍照识别食物</h3>
                    <button id="closeCameraModal">×</button>
                </div>
                <div class="modal-body">
                    <div class="camera-container">
                        <video id="cameraVideo" autoplay playsinline></video>
                        <div class="camera-overlay">
                            <div class="camera-guide"></div>
                        </div>
                    </div>
                    <button id="capturePhoto" class="photo-btn">
                        📷 拍摄照片
                    </button>
                </div>
            </div>
        `;
        
        document.body.appendChild(cameraModal);
        
        // 设置视频流
        const video = document.getElementById('cameraVideo');
        video.srcObject = stream;
        
        // 关闭按钮事件
        document.getElementById('closeCameraModal').addEventListener('click', () => {
            this.closeCameraModal(stream);
        });
        
        // 拍摄按钮事件
        document.getElementById('capturePhoto').addEventListener('click', () => {
            this.capturePhoto(stream);
        });
    }

    capturePhoto(stream) {
        const video = document.getElementById('cameraVideo');
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        // 将 canvas 转换为 base64 图片
        const imageDataUrl = canvas.toDataURL('image/jpeg');
        
        // 关闭摄像头
        this.closeCameraModal(stream);
        
        // 模拟食物热量识别
        this.analyzeFoodImage(imageDataUrl);
    }

    closeCameraModal(stream) {
        // 停止视频流
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }
        
        // 移除模态框
        const cameraModal = document.getElementById('cameraModal');
        if (cameraModal) {
            cameraModal.remove();
        }
    }

    analyzeFoodImage(imageDataUrl) {
        const foodResult = document.getElementById('foodResult');
        foodResult.textContent = '正在分析食物...';
        foodResult.className = 'food-result loading';
        
        // 模拟API调用延迟
        setTimeout(() => {
            // 模拟食物识别结果 - 扩展为约50种常见食物
            const mockResults = [
                // 水果类
                { food: '苹果', calories: 52, weight: '100g' },
                { food: '香蕉', calories: 89, weight: '100g' },
                { food: '橙子', calories: 47, weight: '100g' },
                { food: '草莓', calories: 32, weight: '100g' },
                { food: '蓝莓', calories: 57, weight: '100g' },
                { food: '西瓜', calories: 30, weight: '100g' },
                { food: '葡萄', calories: 69, weight: '100g' },
                { food: '菠萝', calories: 50, weight: '100g' },
                { food: '芒果', calories: 60, weight: '100g' },
                { food: '猕猴桃', calories: 61, weight: '100g' },
                { food: '梨', calories: 57, weight: '100g' },
                { food: '桃子', calories: 39, weight: '100g' },
                
                // 蔬菜类
                { food: '菠菜', calories: 23, weight: '100g' },
                { food: '西兰花', calories: 34, weight: '100g' },
                { food: '胡萝卜', calories: 41, weight: '100g' },
                { food: '西红柿', calories: 18, weight: '100g' },
                { food: '黄瓜', calories: 15, weight: '100g' },
                { food: '洋葱', calories: 40, weight: '100g' },
                { food: '生菜', calories: 15, weight: '100g' },
                { food: '茄子', calories: 25, weight: '100g' },
                { food: '芹菜', calories: 16, weight: '100g' },
                { food: '韭菜', calories: 26, weight: '100g' },
                { food: '蒜苔', calories: 61, weight: '100g' },
                { food: '豆角', calories: 34, weight: '100g' },
                { food: '土豆', calories: 77, weight: '100g' },
                { food: '红薯', calories: 86, weight: '100g' },
                { food: '山药', calories: 56, weight: '100g' },
                { food: '莲藕', calories: 70, weight: '100g' },
                { food: '竹笋', calories: 27, weight: '100g' },
                { food: '海带', calories: 13, weight: '100g' },
                
                // 凉菜类
                { food: '拍黄瓜', calories: 30, weight: '100g' },
                { food: '凉拌木耳', calories: 27, weight: '100g' },
                { food: '凉拌黄瓜', calories: 25, weight: '100g' },
                { food: '凉拌菠菜', calories: 35, weight: '100g' },
                { food: '凉拌海带', calories: 20, weight: '100g' },
                { food: '凉拌豆腐', calories: 76, weight: '100g' },
                { food: '凉皮', calories: 117, weight: '100g' },
                { food: '凉面', calories: 167, weight: '100g' },
                
                // 主食类
                { food: '米饭', calories: 130, weight: '100g' },
                { food: '面条', calories: 138, weight: '100g' },
                { food: '面包', calories: 265, weight: '100g' },
                { food: '燕麦', calories: 389, weight: '100g' },
                { food: '馒头', calories: 221, weight: '100g' },
                { food: '包子', calories: 227, weight: '100g' },
                { food: '饺子', calories: 240, weight: '100g' },
                { food: '披萨', calories: 266, weight: '100g' },
                
                // 肉类
                { food: '鸡胸肉', calories: 165, weight: '100g' },
                { food: '鱼肉', calories: 208, weight: '100g' },
                { food: '牛肉', calories: 250, weight: '100g' },
                { food: '猪肉', calories: 242, weight: '100g' },
                { food: '羊肉', calories: 294, weight: '100g' },
                { food: '鸭肉', calories: 240, weight: '100g' },
                { food: '火腿', calories: 333, weight: '100g' },
                
                // 乳制品
                { food: '牛奶', calories: 42, weight: '100ml' },
                { food: '酸奶', calories: 59, weight: '100g' },
                { food: '奶酪', calories: 334, weight: '100g' },
                { food: '黄油', calories: 717, weight: '100g' },
                
                // 其他
                { food: '三明治', calories: 250, weight: '150g' },
                { food: '沙拉', calories: 150, weight: '200g' },
                { food: '坚果', calories: 573, weight: '100g' },
                { food: '巧克力', calories: 546, weight: '100g' },
                { food: '饼干', calories: 478, weight: '100g' },
                { food: '薯片', calories: 547, weight: '100g' },
                { food: '冰淇淋', calories: 207, weight: '100g' },
                { food: '可乐', calories: 42, weight: '100ml' },
                { food: '果汁', calories: 45, weight: '100ml' },
                { food: '咖啡', calories: 2, weight: '100ml' }
            ];
            
            // 随机选择一个结果
            const randomResult = mockResults[Math.floor(Math.random() * mockResults.length)];
            
            // 显示结果
            foodResult.innerHTML = `
                <div><strong>识别结果:</strong> ${randomResult.food}</div>
                <div><strong>热量:</strong> ${randomResult.calories} kcal</div>
                <div><strong>重量:</strong> ${randomResult.weight}</div>
            `;
            foodResult.className = 'food-result success';
            
        }, 2000);
    }
}

new FitnessTracker();