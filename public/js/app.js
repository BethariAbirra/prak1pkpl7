/**
 * ==========================================================
 * MASTER JAVASCRIPT FILE (WARUNGIN - TOKO SEMBAKO)
 * ==========================================================
 */

// --- Variabel Global & State Management ---
const API_URL = 'http://localhost:3000/api'; 

let loggedInUser = null;
let authToken = null;
let currentOrderData = {}; 
let loadedOrdersCache = {}; // Cache untuk menyimpan data pesanan agar detail bisa dibuka.
let allUserOrders = []; // BARU: Cache untuk semua pesanan user untuk keperluan filtering

// --- Helper Functions ---

function formatRupiah(number) {
    if (isNaN(number) || number === null) return 'Rp 0';
    return 'Rp ' + parseFloat(number).toLocaleString('id-ID');
}

function loadStoredState() {
    try {
        const storedToken = sessionStorage.getItem('authToken');
        const storedUser = sessionStorage.getItem('loggedInUser');
        
        if (storedToken && storedUser) {
            authToken = storedToken;
            loggedInUser = JSON.parse(storedUser);
            return true;
        }
    } catch (error) {
        console.error('Error loading stored state:', error);
        clearStoredState();
    }
    return false;
}

function saveStateToStorage() {
    try {
        if (authToken && loggedInUser) {
            sessionStorage.setItem('authToken', authToken);
            sessionStorage.setItem('loggedInUser', JSON.stringify(loggedInUser));
        }
    } catch (error) {
        console.error('Error saving state:', error);
    }
}

function clearStoredState() {
    authToken = null;
    loggedInUser = null;
    sessionStorage.removeItem('authToken');
    sessionStorage.removeItem('loggedInUser');
}

function setAuthState(token, user) {
    authToken = token;
    loggedInUser = user;
    saveStateToStorage();
}

// --- Fungsi UI Dasar (DIEXPOS KE WINDOW) ---
// ... (Fungsi showModal, closeModal, showAlert, showLoading, hideLoading, showLogin, showRegister, validateInput, validateEmailFormat, validatePasswordLength, clearValidationErrors, register, login, logout TIDAK BERUBAH) ...

function showModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.display = 'flex';
        document.body.style.overflow = 'hidden'; 
        modal.classList.add('modal-backdrop');
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.display = 'none';
        document.body.style.overflow = ''; 
        modal.classList.remove('modal-backdrop');
    }
}

function showAlert(message, type) {
    const alertContainer = document.getElementById('alertContainer'); 
    if (!alertContainer) {
        console.error("Elemen dengan ID 'alertContainer' tidak ditemukan.");
        return;
    }

    const alertDiv = document.createElement('div');
    alertDiv.className = `alert alert-${type} fade-in-up`;
    alertDiv.textContent = message;
    alertContainer.prepend(alertDiv); 
    
    setTimeout(() => {
        alertDiv.classList.remove('fade-in-up');
        alertDiv.classList.add('fade-out');
        alertDiv.addEventListener('transitionend', () => alertDiv.remove(), { once: true });
        setTimeout(() => {
             if (alertDiv && alertDiv.parentNode) {
                 alertDiv.remove();
             }
        }, 500);
    }, 3000);
}

function showLoading() {
    document.body.classList.add('loading-state');
    let spinner = document.getElementById('loadingSpinner');
    if (!spinner) {
        spinner = document.createElement('div');
        spinner.id = 'loadingSpinner';
        spinner.className = 'spinner';
        document.body.appendChild(spinner);
    }
}

function hideLoading() {
    document.body.classList.remove('loading-state');
    const spinner = document.getElementById('loadingSpinner');
    if (spinner) {
        spinner.remove();
    }
}

function showLogin() {
    closeModal('registerModal');
    document.getElementById('loginForm')?.reset();
    document.getElementById('loginModal')?.querySelector('.modal-title').focus();
    clearValidationErrors();
    showModal('loginModal');
}

function showRegister() {
    closeModal('loginModal');
    document.getElementById('registerForm')?.reset();
    document.getElementById('registerModal')?.querySelector('.modal-title').focus();
    clearValidationErrors();
    showModal('registerModal');
}

function validateInput(inputId, message) {
    const input = document.getElementById(inputId);
    if (!input || input.value.trim() === '') {
        input?.classList.add('is-invalid');
        const errorElement = input?.closest('.form-group')?.querySelector('.error-message');
        if (errorElement) errorElement.textContent = message;
        return false;
    }
    input.classList.remove('is-invalid');
    const errorElement = input?.closest('.form-group')?.querySelector('.error-message');
    if (errorElement) errorElement.textContent = '';
    return true;
}

function validateEmailFormat(inputId) {
    const input = document.getElementById(inputId);
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    
    if (!input || !emailRegex.test(input.value.trim())) {
        input?.classList.add('is-invalid');
        const errorElement = input?.closest('.form-group')?.querySelector('.error-message');
        if (errorElement) errorElement.textContent = 'Format email tidak valid.';
        return false;
    }
    input.classList.remove('is-invalid');
    const errorElement = input?.closest('.form-group')?.querySelector('.error-message');
    if (errorElement) errorElement.textContent = '';
    return true;
}

function validatePasswordLength(inputId, minLength) {
    const input = document.getElementById(inputId);
    
    if (!input || input.value.trim().length < minLength) {
        input?.classList.add('is-invalid');
        const errorElement = input?.closest('.form-group')?.querySelector('.error-message');
        if (errorElement) errorElement.textContent = `Password minimal ${minLength} karakter.`;
        return false;
    }
    input.classList.remove('is-invalid');
    const errorElement = input?.closest('.form-group')?.querySelector('.error-message');
    if (errorElement) errorElement.textContent = '';
    return true;
}

function clearValidationErrors() {
    document.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));
    document.querySelectorAll('.error-message').forEach(el => el.textContent = '');
}

async function register(event) {
    event.preventDefault();
    clearValidationErrors();
    const isUsernameValid = validateInput('registerUsername', 'Username wajib diisi.');
    const isEmailValid = validateInput('registerEmail', 'Email wajib diisi.') && validateEmailFormat('registerEmail');
    const isPasswordValid = validateInput('registerPassword', 'Password wajib diisi.') && validatePasswordLength('registerPassword', 6);
    if (!isUsernameValid || !isEmailValid || !isPasswordValid) {
        showAlert('Harap periksa kembali detail pendaftaran Anda.', 'danger');
        return;
    }
    showLoading();
    try {
        const response = await fetch(`${API_URL}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: document.getElementById('registerUsername').value.trim(),
                email: document.getElementById('registerEmail').value.trim(),
                password: document.getElementById('registerPassword').value.trim()
            })
        });
        const data = await response.json();
        if (response.ok) {
            showAlert(data.message + ' Silakan login.', 'success');
            closeModal('registerModal');
            showLogin();
        } else {
            showAlert('Pendaftaran gagal: ' + (data.error || 'Terjadi kesalahan.'), 'danger');
        }
    } catch (error) {
        showAlert('Terjadi kesalahan server saat pendaftaran. Coba lagi nanti.', 'danger');
        console.error('Error:', error);
    } finally {
        hideLoading();
    }
}

async function login(event) {
    event.preventDefault();
    clearValidationErrors();
    const isEmailValid = validateInput('loginEmail', 'Email wajib diisi.');
    const isPasswordValid = validateInput('loginPassword', 'Password wajib diisi.');
    if (!isEmailValid || !isPasswordValid) {
        showAlert('Harap periksa kembali email dan password Anda.', 'danger');
        return;
    }
    showLoading();
    try {
        const response = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: document.getElementById('loginEmail').value.trim(),
                password: document.getElementById('loginPassword').value.trim()
            })
        });
        const data = await response.json();
        if (response.ok) {
            setAuthState(data.token, data.user);
            showAlert(`Login berhasil! Selamat datang, ${data.user.username}.`, 'success');
            closeModal('loginModal');
            if (data.user.role === 'admin') {
                window.location.href = 'admin.html';
            } else {
                updateUI();
            }
        } else {
            showAlert('Login gagal. Periksa kembali email dan password Anda.', 'danger');
        }
    } catch (error) {
        showAlert('Terjadi kesalahan server saat login.', 'danger');
        console.error('Error:', error);
    } finally {
        hideLoading();
    }
}

function logout() {
    clearStoredState();
    showAlert('Anda telah log out.', 'success');
    document.cookie = 'connect.sid=; Max-Age=-99999999;'; 
    setTimeout(() => {
        window.location.href = 'index.html';
    }, 500);
}


// --- User Dashboard (Riwayat Pesanan) ---

async function renderDashboard() {
    if (!loggedInUser || !authToken || window.location.pathname.includes('admin.html')) return;
    
    // Perbarui Info User
    document.getElementById('userName').textContent = loggedInUser.username;
    document.getElementById('userNameMini').textContent = loggedInUser.username;
    document.getElementById('userEmail').textContent = loggedInUser.email;
    document.getElementById('userAvatar').textContent = loggedInUser.username.charAt(0).toUpperCase();
    
    showLoading();
    try {
        const response = await fetch(`${API_URL}/orders`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        if (response.status === 401) { 
            clearStoredState();
            showAlert('Session expired. Silakan login kembali.', 'danger');
            updateUI();
            hideLoading();
            return;
        }
        
        const userOrders = await response.json();
        
        // Simpan semua pesanan ke cache global untuk filtering
        allUserOrders = userOrders;
        loadedOrdersCache = {};
        userOrders.forEach(order => {
            loadedOrdersCache[order.id] = order;
        });

        // Panggil fungsi render dengan filter 'all' secara default
        applyOrderFilter('all');

    } catch (error) {
        showAlert('Gagal memuat riwayat pesanan.', 'danger');
        console.error('Error fetching user orders:', error);
    } finally {
        hideLoading();
    }
}


/**
 * BARU: Fungsi untuk memfilter dan me-render daftar pesanan user.
 */
function applyOrderFilter(statusFilter) {
    const ordersContainer = document.getElementById('ordersContainer');
    const filterButtons = document.querySelectorAll('.filter-order-btn');

    if (!ordersContainer) return;

    // Set tombol filter aktif
    filterButtons.forEach(btn => btn.classList.remove('active'));
    document.getElementById(`filter${statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)}Btn`)?.classList.add('active');

    // Filter pesanan
    const filteredOrders = allUserOrders
        .filter(order => statusFilter === 'all' || order.status.toLowerCase() === statusFilter.toLowerCase())
        .sort((a, b) => b.id - a.id); 

    ordersContainer.innerHTML = '';

    if (filteredOrders.length === 0) {
        ordersContainer.innerHTML = `<p class="text-center muted">Tidak ada pesanan dengan status "${statusFilter.toUpperCase()}".</p>`;
    } else {
        filteredOrders.forEach(order => {
            const statusClass = `status-${order.status.toLowerCase().replace(' ', '-')}`;
            const orderElement = document.createElement('div');
            orderElement.className = 'order-card mb-2 pointer fade-in-up'; 
            
            orderElement.onclick = () => window.showOrderDetailModalFromCache(order.id, false);
            
            orderElement.style.padding = '20px';
            orderElement.innerHTML = `
                <div class="order-header">
                    <div class="order-id-section">
                        <p class="order-id">#${order.id}</p>
                        <p class="order-date"><i class="fas fa-calendar-alt"></i> ${new Date(order.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                    </div>
                    <span class="order-status ${statusClass} flex-center">${order.status} <i class="fas fa-external-link-alt ml-1 text-sm"></i></span>
                </div>
                <div class="order-items-summary">
                    <p class="text-sm muted">${order.items.length} item. Total: <span class="text-danger font-bold">${formatRupiah(order.totalAmount)}</span></p>
                    <p class="text-sm muted">Penerima: ${order.receiverName || 'N/A'} - ${order.deliveryCity || 'N/A'}</p>
                </div>
            `;
            ordersContainer.appendChild(orderElement);
        });
    }
}


// --- FUNGSI UNIVERSAL: Modal Detail Pesanan ---

/**
 * MODIFIKASI: Tambahkan tombol Download Resi di Modal Detail Pesanan.
 */
function showOrderDetailModal(order, isAdmin = false) {
    const detailContent = document.getElementById('orderDetailContent');
    if (!detailContent) return;

    // Item List
    const itemList = order.items.map(item => `
        <div class="order-item-row flex-between">
            <div class="flex-col">
                <p class="font-semibold text-primary">${item.name}</p>
                <p class="text-sm muted">Harga Satuan: ${formatRupiah(item.price)}</p>
            </div>
            <div class="text-right">
                <p class="font-bold">x${item.quantity}</p>
                <p class="order-item-price">${formatRupiah(item.price * item.quantity)}</p>
            </div>
        </div>
    `).join('');

    // Admin Controls
    const adminControls = isAdmin ? `
        <h3 class="modal-subtitle mt-3"><i class="fas fa-wrench"></i> Aksi Admin</h3>
        <div class="flex gap-2 mb-3">
            <select id="adminStatusSelect" class="form-select w-100">
                <option value="pending" ${order.status === 'pending' ? 'selected' : ''}>Pending</option>
                <option value="processing" ${order.status === 'processing' ? 'selected' : ''}>Processing</option>
                <option value="completed" ${order.status === 'completed' ? 'selected' : ''}>Completed</option>
                <option value="cancelled" ${order.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>
            <button class="btn btn-success btn-sm" onclick="window.changeOrderStatus(${order.id}, document.getElementById('adminStatusSelect').value); closeModal('orderDetailModal');">
                <i class="fas fa-check"></i> Update Status
            </button>
        </div>
    ` : '';
    
    const adminUserLink = isAdmin ? `<p class="text-sm font-semibold mt-1">User: ${order.username} (ID: ${order.userId})</p>` : '';

    // Tombol Download Resi (Hanya muncul jika bukan admin DAN status completed/processing)
    const downloadResiButton = !isAdmin && ['completed', 'processing'].includes(order.status.toLowerCase()) ? 
        `<button class="btn btn-secondary mt-3 w-100" onclick="window.downloadResi(${order.id})">
            <i class="fas fa-download"></i> Download Resi
        </button>` : '';

    detailContent.innerHTML = `
        <div class="flex-between mb-3">
            <h3 class="modal-title" style="margin: 0; padding: 0; border: none; font-size: 1.5rem;">Pesanan #${order.id}</h3>
            <span class="order-status status-${order.status.toLowerCase().replace(' ', '-')}">${order.status}</span>
        </div>
        ${adminUserLink}
        <p class="text-sm muted mb-3">Dibuat: ${new Date(order.createdAt).toLocaleString('id-ID')}</p>

        <h3 class="modal-subtitle"><i class="fas fa-user-check"></i> Info Penerima</h3>
        <div class="order-shipping-info">
            <p><strong>Nama:</strong> ${order.receiverName}</p>
            <p><strong>HP:</strong> ${order.contactPhone}</p>
            <p><strong>Email:</strong> ${order.contactEmail || '-'}</p>
            <p><strong>Alamat:</strong> ${order.deliveryAddress}</p>
            <p><strong>Lokasi:</strong> ${order.deliveryDistrict}, ${order.deliveryCity}, ${order.deliveryProvince}</p>
            <p><strong>Catatan:</strong> ${order.notes || '-'}</p>
            <p><strong>Metode Pembayaran:</strong> ${order.paymentMethod}</p>
        </div>
        
        <h3 class="modal-subtitle"><i class="fas fa-box"></i> Detail Item (${order.items.length})</h3>
        <div class="order-items-list mb-3">
            ${itemList}
        </div>
        
        <div class="order-footer flex-between border-top pt-2">
            <p class="order-total-label font-bold text-lg">Total Pembayaran:</p>
            <p class="order-total text-danger text-2xl">${formatRupiah(order.totalAmount)}</p>
        </div>
        
        ${downloadResiButton}
        ${adminControls}
    `;

    showModal('orderDetailModal');
}

// --- FUNGSI HELPER BARU: Mengambil dari Cache ---

function showOrderDetailModalFromCache(orderId, isAdmin = false) {
    const order = loadedOrdersCache[orderId];
    if (order) {
        showOrderDetailModal(order, isAdmin); 
    } else {
        showAlert('Detail pesanan tidak ditemukan di memori. Coba refresh halaman.', 'danger');
    }
}


/**
 * BARU: Fungsi untuk menghasilkan dan mendownload resi.
 * Catatan: Asumsi fungsi ini men-trigger pembuatan dokumen di sisi server.
 */
async function downloadResi(orderId) {
    if (!authToken || !loggedInUser) { return; }
    showLoading();
    try {
        // Panggil API untuk mendapatkan data resi/PDF
        const response = await fetch(`${API_URL}/orders/${orderId}/receipt`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });

        if (response.status === 401) { clearStoredState(); showAlert('Session expired. Silakan login kembali.', 'danger'); updateUI(); return; }

        if (!response.ok) throw new Error('Gagal mendapatkan resi dari server.');

        // Asumsikan server mengirimkan file PDF/teks
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Resi_Pesanan_${orderId}.pdf`; // Ganti dengan ekstensi yang sesuai
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        showAlert(`Resi Pesanan #${orderId} berhasil di-download.`, 'success');

    } catch (error) {
        showAlert(`Gagal mendownload resi: ${error.message}`, 'danger');
        console.error('Error downloading receipt:', error);
    } finally {
        hideLoading();
    }
}


// --- FUNGSI EDIT PROFIL BARU ---
// ... (Fungsi showProfileEditModal, saveProfile TIDAK BERUBAH) ...

function showProfileEditModal() {
    if (!loggedInUser) return;
    
    closeModal('profileModal');
    clearValidationErrors();

    document.getElementById('editUsername').value = loggedInUser.username;
    document.getElementById('editEmail').value = loggedInUser.email;
    document.getElementById('editNewPassword').value = '';
    
    showModal('profileEditModal');
}

async function saveProfile(event) {
    event.preventDefault();
    if (!loggedInUser || !authToken) return;

    clearValidationErrors();
    const username = document.getElementById('editUsername').value.trim();
    const email = document.getElementById('editEmail').value.trim();
    const newPassword = document.getElementById('editNewPassword').value.trim();
    
    // Validasi
    const isUsernameValid = validateInput('editUsername', 'Username wajib diisi.');
    const isEmailValid = validateInput('editEmail', 'Email wajib diisi.') && validateEmailFormat('editEmail');

    if (!isUsernameValid || !isEmailValid) {
        showAlert('Harap periksa kembali detail yang ingin Anda ubah.', 'danger');
        return;
    }
    if (newPassword && newPassword.length < 6) {
        showAlert('Password baru minimal 6 karakter.', 'danger');
        return;
    }

    const payload = {
        username,
        email,
    };

    if (newPassword) {
        payload.password = newPassword;
    }

    showLoading();
    try {
        const response = await fetch(`${API_URL}/profile`, { // Asumsikan API endpoint untuk update profile
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
            body: JSON.stringify(payload)
        });

        if (response.status === 401) { 
            clearStoredState();
            showAlert('Session expired. Silakan login kembali.', 'danger');
            updateUI();
            return;
        }

        const data = await response.json();
        if (response.ok) {
            // Update local state dan storage
            loggedInUser = data.user;
            saveStateToStorage();
            
            showAlert('Profil berhasil diperbarui.', 'success');
            closeModal('profileEditModal');
            updateUI(); 
            showModal('profileModal'); // Kembali ke dasbor
        } else {
            showAlert('Gagal memperbarui profil: ' + (data.error || 'Terjadi kesalahan.'), 'danger');
        }

    } catch (error) {
        showAlert('Terjadi kesalahan server saat menyimpan profil.', 'danger');
        console.error('Error saving profile:', error);
    } finally {
        hideLoading();
    }
}


// --- Item & Tampilan Utama ---
// ... (Fungsi fetchItems, renderItems, filterItems, sortItems TIDAK BERUBAH) ...

async function fetchItems() {
    showLoading();
    try {
        const response = await fetch(`${API_URL}/items`);
        if (!response.ok) { 
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const items = await response.json();
        renderItems(items);
    } catch (error) {
        showAlert(`Gagal memuat katalog sembako dari server. Cek koneksi server (${error.message}).`, 'danger');
        console.error('Error fetching items:', error);
    } finally {
        hideLoading();
    }
}

function renderItems(itemsToRender) {
    const itemsGrid = document.getElementById('itemsGrid');
    if (!itemsGrid) return;
    itemsGrid.innerHTML = '';
    if (itemsToRender.length === 0) {
        itemsGrid.innerHTML = `<p class="text-center w-full muted" style="grid-column: 1 / -1;">Tidak ada produk sembako yang tersedia saat ini.</p>`;
        return;
    }

    itemsToRender.forEach(item => {
        const itemCard = document.createElement('div');
        itemCard.className = 'item-card';
        itemCard.dataset.category = item.category || 'all'; 
        
        const priceHTML = item.originalPrice && item.originalPrice !== item.price ?
            `<span class="item-price-old" style="text-decoration: line-through; color: #888; font-size: 0.9em;">${formatRupiah(item.originalPrice)}</span>` : '';

        const badgeHTML = item.badge ? `<div class="item-badge">${item.badge}</div>` : '';

        // Menyematkan objek item yang sudah di-escape ke dalam onclick
        const itemJson = JSON.stringify(item).replace(/"/g, '&quot;');

        itemCard.innerHTML = `
            ${badgeHTML}
            <div class="item-img-container">
                <img src="${item.image}" onerror="this.onerror=null;this.src='https://via.placeholder.com/220x180?text=SEMBAKO'" alt="${item.name}" class="item-img">
            </div>
            <div class="item-info">
                <h4 class="item-title">${item.name}</h4>
                <p class="item-description">${item.description || 'Deskripsi singkat produk sembako.'}</p>
                <div class="item-prices">
                    ${priceHTML}
                    <p class="item-price">${formatRupiah(item.price)}</p>
                </div>
                <div class="item-actions">
                    <button class="btn btn-primary add-to-cart-btn" onclick='window.addToCart(${itemJson})'><i class="fas fa-cart-plus"></i> Beli</button>
                </div>
            </div>
        `;
        itemsGrid.appendChild(itemCard);
    });
}

function filterItems(category) {
    const allItems = document.querySelectorAll('.items-grid .item-card');
    if (category === 'all') {
        allItems.forEach(item => item.style.display = 'flex');
    } else {
        let found = false;
        allItems.forEach(item => {
            if (item.dataset.category === category) { 
                item.style.display = 'flex';
                found = true;
            } else {
                item.style.display = 'none';
            }
        });
        if (!found) {
            showAlert(`Tidak ada produk ditemukan untuk kategori: ${category}.`, 'warning');
        }
    }
    document.querySelectorAll('.filter-tab').forEach(btn => btn.classList.remove('active'));
    
    // Logika penentuan ID tombol filter berdasarkan kategori Warungin
    let btnId;
    const categoryMap = {
        'all': 'filterAllBtn',
        'rice': 'filterRiceBtn',
        'oil': 'filterOilBtn',
        'noodle': 'filterNoodleBtn',
        'cleaning': 'filterCleaningBtn'
    };
    btnId = categoryMap[category];

    document.getElementById(btnId)?.classList.add('active');
}

function sortItems(sortValue) {
    const itemsGrid = document.getElementById('itemsGrid');
    if (!itemsGrid) return;
    const items = Array.from(itemsGrid.querySelectorAll('.item-card'));
    items.sort((a, b) => {
        // Fungsi untuk membersihkan harga dan mengubahnya menjadi float
        const cleanPrice = (text) => {
             const cleanText = text.replace(/[^0-9,-]/g, '').replace(/\./g, '').replace(',', '.');
             return parseFloat(cleanText) || 0;
        };
        const priceA = cleanPrice(a.querySelector('.item-price').textContent);
        const priceB = cleanPrice(b.querySelector('.item-price').textContent);
        
        if (sortValue === 'price_low') {
            return priceA - priceB;
        } else if (sortValue === 'price_high') {
            return priceB - priceA;
        }
        return 0;
    });
    items.forEach(item => itemsGrid.appendChild(item));
}

// --- Keranjang logic ---
// ... (Fungsi addToCart, updateCartCount, showCart, changeQuantity, removeFromCart TIDAK BERUBAH) ...

async function addToCart(item) {
    if (!authToken || !loggedInUser) {
        showAlert('Anda harus login terlebih dahulu untuk menambahkan ke keranjang.', 'danger');
        showLogin();
        return;
    }
    showLoading();
    try {
        const response = await fetch(`${API_URL}/cart/add`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
            body: JSON.stringify({ item }) 
        });
        const data = await response.json();
        if (response.ok) {
            showAlert(`${item.name} berhasil ditambahkan ke keranjang!`, 'success');
            updateCartCount();
        } else {
            if (response.status === 401) {
                clearStoredState();
                showAlert('Session expired. Silakan login kembali.', 'danger');
                updateUI();
                return;
            }
            showAlert('Gagal menambahkan ke keranjang: ' + (data.error || 'Terjadi kesalahan.'), 'danger');
        }
    } catch (error) {
        showAlert('Terjadi kesalahan server saat menambahkan ke keranjang.', 'danger');
        console.error('Error adding to cart:', error);
    } finally {
        hideLoading();
    }
}

async function updateCartCount() {
    if (!authToken || !loggedInUser) {
        const cartItemCount = document.getElementById('cartItemCount');
        if (cartItemCount) cartItemCount.textContent = '0';
        return;
    }
    try {
        const response = await fetch(`${API_URL}/cart`, { headers: { 'Authorization': `Bearer ${authToken}` } });
        if (response.status === 401) { clearStoredState(); updateUI(); return; }
        const data = await response.json();
        const cartItemCount = document.getElementById('cartItemCount');
        if (cartItemCount) {
            const totalItems = data.cart.reduce((total, item) => total + item.quantity, 0);
            cartItemCount.textContent = totalItems;
        }
    } catch (error) {
        console.error('Error fetching cart data:', error);
    }
}

async function showCart() {
    const cartItemsContainer = document.getElementById('cartItemsContainer');
    const cartTotal = document.getElementById('cartTotal');
    if (!cartItemsContainer || !cartTotal) return;
    if (!authToken || !loggedInUser) { showAlert('Anda harus login untuk melihat keranjang.', 'danger'); closeModal('cartModal'); showLogin(); return; }
    
    // SINKRONISASI: Isi form checkout dengan data user yang login (jika ada)
    syncCheckoutFormWithUserData();
    
    showLoading();
    try {
        const response = await fetch(`${API_URL}/cart`, { headers: { 'Authorization': `Bearer ${authToken}` } });
        if (response.status === 401) { clearStoredState(); showAlert('Session expired. Silakan login kembali.', 'danger'); updateUI(); hideLoading(); return; }
        const data = await response.json();
        const cart = data.cart;
        cartItemsContainer.innerHTML = '';
        let total = 0;

        if (cart.length === 0) {
            cartItemsContainer.innerHTML = `<p class="text-center muted">Keranjang Anda kosong.</p>`;
            document.getElementById('checkoutForm')?.classList.add('hidden');
        } else {
            document.getElementById('checkoutForm')?.classList.remove('hidden');
            cart.forEach(item => {
                const itemElement = document.createElement('div');
                itemElement.className = 'cart-item-card';
                itemElement.innerHTML = `
                    <div class="cart-item-info">
                        <img src="${item.image}" onerror="this.onerror=null;this.src='https://via.placeholder.com/80x80?text=Item'" alt="${item.name}" class="cart-item-image">
                        <div class="cart-item-details">
                            <p class="cart-item-name">${item.name}</p>
                            <div class="cart-item-quantity-controls">
                                <button class="btn btn-sm btn-secondary" onclick="window.changeQuantity(${item.id}, -1)">-</button>
                                <span style="font-weight: 600;">${item.quantity}</span>
                                <button class="btn btn-sm btn-secondary" onclick="window.changeQuantity(${item.id}, 1)">+</button>
                            </div>
                        </div>
                    </div>
                    <div class="flex-center">
                        <p class="cart-item-price">${formatRupiah(item.price * item.quantity)}</p>
                        <button class="btn btn-danger btn-sm" onclick="window.removeFromCart(${item.id})" style="margin-left: 10px;">Hapus</button>
                    </div>
                `;
                cartItemsContainer.appendChild(itemElement);
                total += item.price * item.quantity;
            });
        }
        cartTotal.textContent = formatRupiah(total);
        showModal('cartModal');
    } catch (error) {
        showAlert('Gagal memuat keranjang belanja.', 'danger');
        console.error('Error showing cart:', error);
    } finally {
        hideLoading();
    }
}

async function changeQuantity(itemId, change) {
    if (!authToken || !loggedInUser) { showAlert('Session expired. Silakan login kembali.', 'danger'); showLogin(); return; }
    const payload = { itemId, change };
    showLoading();
    try {
        const response = await fetch(`${API_URL}/cart/update`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` }, body: JSON.stringify(payload) });
        if (response.status === 401) { clearStoredState(); showAlert('Session expired. Silakan login kembali.', 'danger'); updateUI(); hideLoading(); return; }
        if (response.ok) { showCart(); updateCartCount(); } 
        else { const data = await response.json(); showAlert('Gagal mengubah jumlah item: ' + (data.error || 'Terjadi kesalahan.'), 'danger'); }
    } catch (error) { showAlert('Terjadi kesalahan saat mengubah jumlah item.', 'danger'); console.error('Error changing quantity:', error); } finally { hideLoading(); }
}

async function removeFromCart(itemId) {
    if (!authToken || !loggedInUser) { showAlert('Session expired. Silakan login kembali.', 'danger'); showLogin(); return; }
    showLoading();
    try {
        const response = await fetch(`${API_URL}/cart/remove/${itemId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${authToken}` } });
        if (response.status === 401) { clearStoredState(); showAlert('Session expired. Silakan login kembali.', 'danger'); updateUI(); hideLoading(); return; }
        if (response.ok) { showAlert('Produk berhasil dihapus dari keranjang.', 'success'); showCart(); updateCartCount(); } 
        else { const data = await response.json(); showAlert('Gagal menghapus produk: ' + (data.error || 'Terjadi kesalahan.'), 'danger'); }
    } catch (error) { showAlert('Terjadi kesalahan saat menghapus produk.', 'danger'); console.error('Error removing from cart:', error); } finally { hideLoading(); }
}

// --- Checkout COD Logic ---

/**
 * BARU: Fungsi untuk menyinkronkan form checkout dengan data user yang login.
 * Data yang disinkronkan: Email, Nama, Nomor HP (jika sudah disimpan di profil).
 * Asumsi: Ada field `defaultAddress` di objek `loggedInUser` jika sudah disimpan sebelumnya.
 */
function syncCheckoutFormWithUserData() {
    if (!loggedInUser) return;

    // Field Data Pemesan
    const receiverNameInput = document.getElementById('receiverNameInput');
    const emailInput = document.getElementById('emailInput'); // ASUMSI ID 'emailInput' ada
    const phoneInput = document.getElementById('phoneInput');

    // Field Detail Alamat
    // ASUMSI ID 'provinceSelect' untuk dropdown provinsi
    const provinceInput = document.getElementById('provinceSelect'); 
    const cityInput = document.getElementById('cityInput');
    const districtInput = document.getElementById('districtInput');
    const addressInput = document.getElementById('addressInput');

    if (receiverNameInput) receiverNameInput.value = loggedInUser.username || '';
    if (emailInput) emailInput.value = loggedInUser.email || '';
    // Asumsi: Jika user memiliki field phone, gunakan itu. Jika tidak, biarkan kosong.
    if (phoneInput) phoneInput.value = loggedInUser.phone || ''; 

    // Isi alamat default jika ada
    if (loggedInUser.defaultAddress) {
        const address = loggedInUser.defaultAddress;
        if (provinceInput) provinceInput.value = address.province || '';
        if (cityInput) cityInput.value = address.city || '';
        if (districtInput) districtInput.value = address.district || '';
        if (addressInput) addressInput.value = address.address || '';
    }
}


function resetOrderState() {
    currentOrderData.receiverName = ''; 
    currentOrderData.address = '';
    currentOrderData.province = ''; 
    currentOrderData.city = ''; 
    currentOrderData.district = ''; 
    currentOrderData.phone = '';
    currentOrderData.email = ''; // BARU
    currentOrderData.notes = '';
}

async function handleApiError(response) {
    if (response.status === 401) {
        clearStoredState();
        showAlert('Sesi Anda telah berakhir. Silakan login kembali.', 'danger');
        showLogin();
        throw new Error('Session expired');
    }
    const data = await response.json();
    throw new Error(data.error || 'Terjadi kesalahan pada server.');
}

/**
 * MODIFIKASI: Ambil data email dan gunakan ID yang sesuai untuk dropdown provinsi.
 */
function checkout(event) {
    event.preventDefault();
    if (!loggedInUser || !authToken) {
        showAlert('Anda harus login terlebih dahulu untuk checkout.', 'danger');
        closeModal('cartModal');
        showLogin();
        return;
    }

    const receiverName = document.getElementById('receiverNameInput').value.trim();
    const email = document.getElementById('emailInput').value.trim(); // BARU: Ambil Email
    const phone = document.getElementById('phoneInput').value.trim();
    const province = document.getElementById('provinceSelect').value.trim(); // MODIFIKASI: ID ganti ke provinceSelect
    const city = document.getElementById('cityInput').value.trim();
    const district = document.getElementById('districtInput').value.trim(); 
    const address = document.getElementById('addressInput').value.trim();
    const notes = document.getElementById('notesInput').value.trim();

    if (!receiverName || !email || !address || !phone || !province || !city || !district) { 
        showAlert('Semua kolom Data Pemesan dan Alamat wajib diisi.', 'danger');
        return;
    }
    
    // Basic validation
    if (!validateEmailFormat('emailInput')) {
         showAlert('Format email tidak valid.', 'danger');
         return;
    }
    if (!/^\+?[0-9]{8,15}$/.test(phone.replace(/\s/g, ''))) {
        showAlert('Nomor HP tidak valid.', 'danger');
        return;
    }

    currentOrderData.receiverName = receiverName;
    currentOrderData.email = email; // BARU
    currentOrderData.phone = phone;
    currentOrderData.province = province; 
    currentOrderData.city = city;
    currentOrderData.district = district; 
    currentOrderData.address = address;
    currentOrderData.notes = notes;
    
    showLoading();
    
    fetch(`${API_URL}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
        body: JSON.stringify(currentOrderData) 
    })
    .then(response => {
        if (!response.ok) return handleApiError(response);
        return response.json();
    })
    .then(data => {
        hideLoading();
        
        // Update currentOrderData dari respons server
        currentOrderData.totalAmount = data.order.totalAmount; 
        currentOrderData.receiverName = data.order.receiverName;
        currentOrderData.phone = data.order.contactPhone; 
        currentOrderData.email = data.order.contactEmail; // BARU
        
        showAlert('Pesanan COD Anda berhasil dibuat!', 'success');
        closeModal('cartModal');
        showPurchaseConfirmation(data.order);
        updateCartCount();
        resetOrderState();
    })
    .catch(error => {
        hideLoading();
        showAlert(`Gagal membuat pesanan: ${error.message}`, 'danger');
        console.error('Error during COD checkout:', error);
        resetOrderState();
    });
}

function showPurchaseConfirmation(order) {
    const purchaseSummary = document.getElementById('purchaseSummary');
    if (!purchaseSummary) return;
    
    const receiverName = currentOrderData.receiverName || 'Pelanggan'; 

    purchaseSummary.innerHTML = `
        <p><strong>Order ID:</strong> #${order.id}</p>
        <p><strong>Penerima:</strong> ${receiverName} (${currentOrderData.phone})</p>
        <p><strong>Email:</strong> ${currentOrderData.email || '-'}</p>
        <p><strong>Alamat:</strong> ${currentOrderData.address}</p>
        <p><strong>Lokasi:</strong> ${currentOrderData.district}, ${currentOrderData.city}, ${currentOrderData.province}</p>
        <p><strong>Total Pembayaran:</strong> <strong style="color: var(--color-danger);">${formatRupiah(order.totalAmount)}</strong></p>
        <p><strong>Metode:</strong> Bayar di Tempat (COD)</p>
        <p><strong>Status Order:</strong> ${order.status}</p>
    `;
    // Tambahkan tombol download resi di konfirmasi
     if (['completed', 'processing'].includes(order.status.toLowerCase())) {
        purchaseSummary.innerHTML += `
             <button class="btn btn-secondary mt-3 w-100" onclick="window.downloadResi(${order.id}); closeModal('purchaseConfirmModal');">
                <i class="fas fa-download"></i> Download Resi
             </button>
        `;
    }
    showModal('purchaseConfirmModal');
}

// --- Admin Dashboard Logic: Orders ---
// ... (Fungsi changeOrderStatus, showAdminOrders TIDAK BERUBAH) ...

async function changeOrderStatus(orderId, newStatus) {
    if (!authToken || loggedInUser.role !== 'admin') { return; }
    showLoading();
    try {
        const response = await fetch(`${API_URL}/orders/${orderId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
            body: JSON.stringify({ status: newStatus })
        });
        if (!response.ok) throw await handleApiError(response);
        showAlert(`Status Order #${orderId} berhasil diubah menjadi ${newStatus}.`, 'success');
        showAdminOrders(document.getElementById('orderSearchInput')?.value || ''); 
    } catch (error) {
        showAlert('Gagal mengubah status pesanan.', 'danger');
        console.error('Error changing order status:', error);
    } finally {
        hideLoading();
    }
}

async function showAdminOrders(searchTerm = '') {
    if (!authToken || !loggedInUser || loggedInUser.role !== 'admin') { 
        window.location.href = '/'; 
        return; 
    }
    const adminContent = document.getElementById('adminContent');
    if (!adminContent) return;
    
    // Set active button
    document.getElementById('adminOrdersBtn')?.classList.add('active-tab');
    document.getElementById('adminItemsBtn')?.classList.remove('active-tab');

    showLoading();
    try {
        const url = searchTerm 
            ? `${API_URL}/orders/all?search=${encodeURIComponent(searchTerm)}`
            : `${API_URL}/orders/all`;

        const response = await fetch(url, { 
            headers: { 'Authorization': `Bearer ${authToken}` } 
        });
        if (!response.ok) throw new Error('Failed to fetch orders.');
        let orders = await response.json();
        orders.sort((a, b) => b.id - a.id); 

        // --- Perbaikan Detail Pesanan: Reset dan Isi Cache ---
        loadedOrdersCache = {}; // Isi ulang cache admin
        orders.forEach(order => {
            loadedOrdersCache[order.id] = order;
        });
        // --- Akhir Perbaikan ---

        // 2. Render HTML
        adminContent.innerHTML = `
            <div class="flex-between mb-3 mt-4">
                <h3 class="section-subtitle font-bold text-xl text-primary">Daftar Semua Pesanan (${orders.length} Total)</h3>
                <input type="text" id="orderSearchInput" class="form-input" placeholder="Cari ID, User, atau Kota..." style="max-width: 300px;" value="${searchTerm}">
            </div>
            <div id="ordersTableContainer" class="table-responsive shadow-md rounded-lg">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>User</th>
                            <th>Penerima/Lokasi</th>
                            <th>Total</th>
                            <th>Status</th>
                            <th>Tanggal</th>
                            <th>Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${orders.map(order => {
                            // Panggil handler cache dengan ID
                            return `
                            <tr>
                                <td data-label="ID">#${order.id}</td>
                                <td data-label="User"><span class="font-semibold">${order.username}</span></td>
                                <td data-label="Penerima/Lokasi">
                                    <span class="text-sm">${order.receiverName}</span><br>
                                    <span class="text-xs muted">${order.deliveryCity}</span>
                                </td>
                                <td data-label="Total" class="font-bold text-danger">${formatRupiah(order.totalAmount)}</td>
                                <td data-label="Status">
                                    <span class="order-status status-${order.status.toLowerCase()}">${order.status}</span>
                                </td>
                                <td data-label="Tanggal">${new Date(order.createdAt).toLocaleDateString('id-ID')}</td>
                                <td data-label="Aksi">
                                    <button class="btn btn-sm btn-info" onclick="window.showOrderDetailModalFromCache(${order.id}, true)">
                                        <i class="fas fa-eye"></i> Detail
                                    </button>
                                </td>
                            </tr>
                            `}).join('')}
                    </tbody>
                </table>
                ${orders.length === 0 ? '<p class="text-center muted p-4">Tidak ada pesanan ditemukan.</p>' : ''}
            </div>
        `;
        
        // 3. Tambahkan Event Listener Search (Real-time)
        document.getElementById('orderSearchInput')?.addEventListener('input', (e) => {
            showAdminOrders(e.target.value); 
        });

    } catch (error) {
        showAlert('Gagal memuat pesanan admin.', 'danger');
        console.error('Error fetching admin orders:', error);
    } finally {
        hideLoading();
    }
}

// --- Admin Dashboard Logic: Items (CRUD Penuh) ---
// ... (Fungsi showAdminItems, showItemModal, saveItem, deleteItem TIDAK BERUBAH) ...

async function showAdminItems() { 
    if (!authToken || !loggedInUser || loggedInUser.role !== 'admin') { return; }
    const adminContent = document.getElementById('adminContent');
    if (!adminContent) return;

    // Set active button
    document.getElementById('adminOrdersBtn')?.classList.remove('active-tab');
    document.getElementById('adminItemsBtn')?.classList.add('active-tab');

    showLoading();
    try {
        // Panggil API untuk mendapatkan semua produk
        const response = await fetch(`${API_URL}/items`, { 
            headers: { 'Authorization': `Bearer ${authToken}` } 
        });
        if (!response.ok) throw await handleApiError(response);
        
        const items = await response.json();
        
        // 1. Render HTML
        adminContent.innerHTML = `
            <div class="flex-between mb-3 mt-4">
                <h3 class="section-subtitle font-bold text-xl text-primary">Kelola Daftar Katalog Sembako (${items.length} Total)</h3>
                <button class="btn btn-primary" onclick="window.showItemModal()"><i class="fas fa-plus"></i> Tambah Produk Baru</button>
            </div>
            <div id="itemsTableContainer" class="table-responsive shadow-md rounded-lg">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Nama</th>
                            <th>Kategori</th>
                            <th>Harga Jual</th>
                            <th>Harga Asli</th>
                            <th>Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${items.map(item => `
                            <tr>
                                <td data-label="ID">#${item.id}</td>
                                <td data-label="Nama" class="font-semibold">${item.name}</td>
                                <td data-label="Kategori">${item.category}</td>
                                <td data-label="Harga Jual" class="font-bold text-danger">${formatRupiah(item.price)}</td>
                                <td data-label="Harga Asli">${item.originalPrice ? formatRupiah(item.originalPrice) : '-'}</td>
                                <td data-label="Aksi" class="flex gap-1">
                                    <button class="btn btn-sm btn-warning" onclick="window.showItemModal(${item.id})">
                                        <i class="fas fa-edit"></i> Edit
                                    </button>
                                    <button class="btn btn-sm btn-danger" onclick="window.deleteItem(${item.id})">
                                        <i class="fas fa-trash"></i> Hapus
                                    </button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
                ${items.length === 0 ? '<p class="text-center muted p-4">Tidak ada produk ditemukan.</p>' : ''}
            </div>
        `;

    } catch (error) {
        showAlert('Gagal memuat daftar produk admin.', 'danger');
        console.error('Error fetching admin items:', error);
    } finally {
        hideLoading();
    }
}

async function showItemModal(itemId = null) { 
    if (!authToken || !loggedInUser || loggedInUser.role !== 'admin') { return; }
    closeModal('orderDetailModal'); // Tutup modal lain jika ada
    clearValidationErrors();
    const modalTitle = document.getElementById('itemModalTitle');
    const form = document.getElementById('itemForm');
    
    // Reset form dan input ID
    form?.reset();
    document.getElementById('itemId').value = ''; 

    // Update opsi kategori produk untuk Warungin
    const categorySelect = document.getElementById('itemCategory');
    if (categorySelect) {
        categorySelect.innerHTML = `
            <option value="" disabled selected>Pilih Kategori</option>
            <option value="rice">Beras & Pokok</option>
            <option value="oil">Minyak & Gula</option>
            <option value="noodle">Mie Instan & Kaleng</option>
            <option value="cleaning">Pembersih</option>
            <option value="snack">Cemilan & Minuman</option>
        `;
    }

    if (itemId) {
        modalTitle.innerHTML = `<i class="fas fa-edit"></i> Edit Produk #${itemId}`;
        showLoading();
        try {
            const response = await fetch(`${API_URL}/items/${itemId}`, { 
                headers: { 'Authorization': `Bearer ${authToken}` } 
            });
            if (!response.ok) throw new Error('Produk tidak ditemukan.');
            const item = await response.json();
            
            // Isi form dengan data item
            document.getElementById('itemId').value = item.id;
            document.getElementById('itemCategory').value = item.category || '';
            document.getElementById('itemName').value = item.name || '';
            document.getElementById('itemPrice').value = item.price || 0;
            document.getElementById('itemDescription').value = item.description || '';
            document.getElementById('itemImage').value = item.image || '';
            document.getElementById('itemOriginalPrice').value = item.originalPrice || '';
            document.getElementById('itemBadge').value = item.badge || '';
            
        } catch (error) {
            showAlert('Gagal memuat data produk untuk diedit.', 'danger');
            console.error('Error loading item for edit:', error);
        } finally {
            hideLoading();
        }
    } else {
        modalTitle.innerHTML = `<i class="fas fa-plus"></i> Tambah Produk Baru`;
    }
    
    showModal('itemModal');
}

async function saveItem(event) { 
    event.preventDefault();
    
    if (!authToken || loggedInUser.role !== 'admin') { return; }

    const itemId = document.getElementById('itemId').value;
    
    // 1. Validasi Input Dasar
    const category = document.getElementById('itemCategory').value.trim();
    const name = document.getElementById('itemName').value.trim();
    const priceInput = document.getElementById('itemPrice').value.trim();
    
    if (!category || !name || !priceInput) {
        showAlert('Nama, Kategori, dan Harga wajib diisi.', 'danger');
        return;
    }

    const price = parseFloat(priceInput);
    const originalPriceInput = document.getElementById('itemOriginalPrice').value.trim();

    const itemData = {
        category: category,
        name: name,
        price: price,
        description: document.getElementById('itemDescription').value.trim(),
        image: document.getElementById('itemImage').value.trim(),
        // Menggunakan null jika kosong, agar server bisa memprosesnya menjadi undefined (dihapus)
        originalPrice: originalPriceInput ? parseFloat(originalPriceInput) : null, 
        badge: document.getElementById('itemBadge').value.trim()
    };

    const method = itemId ? 'PUT' : 'POST';
    const url = itemId ? `${API_URL}/items/${itemId}` : `${API_URL}/items`;

    showLoading();
    try {
        const response = await fetch(url, {
            method: method,
            headers: { 
                'Content-Type': 'application/json', 
                'Authorization': `Bearer ${authToken}` 
            },
            body: JSON.stringify(itemData)
        });

        if (!response.ok) throw await handleApiError(response);
        
        const action = itemId ? 'diperbarui' : 'ditambahkan';
        showAlert(`Produk berhasil ${action}.`, 'success');
        closeModal('itemModal');
        showAdminItems(); // Refresh daftar item
        
    } catch (error) {
        showAlert(`Gagal menyimpan produk: ${error.message}`, 'danger');
        console.error('Error saving item:', error);
    } finally {
        hideLoading();
    }
}

async function deleteItem(itemId) { 
    if (!authToken || loggedInUser.role !== 'admin') { return; }

    if (!confirm(`Apakah Anda yakin ingin menghapus Produk #${itemId}? Tindakan ini tidak dapat dibatalkan.`)) {
        return;
    }

    showLoading();
    try {
        const response = await fetch(`${API_URL}/items/${itemId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${authToken}` }
        });

        if (!response.ok) throw await handleApiError(response);
        
        showAlert(`Produk #${itemId} berhasil dihapus.`, 'success');
        showAdminItems(); // Refresh daftar item
        
    } catch (error) {
        showAlert(`Gagal menghapus produk: ${error.message}`, 'danger');
        console.error('Error deleting item:', error);
    } finally {
        hideLoading();
    }
}


// --- Main Application Logic & Event Listeners ---

window.showModal = showModal;
window.closeModal = closeModal;
window.addToCart = addToCart;
window.changeQuantity = changeQuantity;
window.removeFromCart = removeFromCart;
window.showItemModal = showItemModal;
window.deleteItem = deleteItem;
window.changeOrderStatus = changeOrderStatus; 
window.showOrderDetailModal = showOrderDetailModal; 
window.showOrderDetailModalFromCache = showOrderDetailModalFromCache; 
window.showAdminOrders = showAdminOrders; 
window.showAdminItems = showAdminItems; 
window.showProfileEditModal = showProfileEditModal; 
window.saveProfile = saveProfile; 
window.scrollToProducts = () => { document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' }); };
window.showAbout = () => showAlert('Ini adalah bagian "Tentang Kami" Toko Sembako Warungin.', 'info');

// === BARIS PERBAIKAN PENTING ===
window.filterItems = filterItems; 
window.applyOrderFilter = applyOrderFilter; // BARU: Expose fungsi filter pesanan
window.downloadResi = downloadResi; // BARU: Expose fungsi download resi


function updateUI() {
    const authButtons = document.getElementById('authButtons');
    const userButtons = document.getElementById('userButtons');
    const welcomeText = document.getElementById('welcomeText');
    const userDashboard = document.getElementById('userDashboard');

    if (loggedInUser) {
        authButtons?.classList.add('hidden');
        userButtons?.classList.remove('hidden');
        if (welcomeText) welcomeText.textContent = `Halo, ${loggedInUser.username}!`;
        userDashboard?.classList.remove('hidden');
        renderDashboard(); // Memuat history pembelian/dashboard user
    } else {
        authButtons?.classList.remove('hidden');
        userButtons?.classList.add('hidden');
        userDashboard?.classList.add('hidden');
    }
    updateCartCount();
    fetchItems();
}

window.addEventListener('load', () => {
    loadStoredState();
    if (window.location.pathname.includes('admin.html')) {
        if (loggedInUser && loggedInUser.role === 'admin') {
            document.getElementById('userWelcomeText').textContent = `Halo, ${loggedInUser.username} (Admin)!`;
            document.getElementById('userWelcomeText').classList.remove('hidden');
            showAdminOrders(); 
        } else {
            window.location.href = '/'; 
        }
    } else {
        updateUI();
    }
});

// Event listeners utama
document.getElementById('loginBtn')?.addEventListener('click', showLogin);
document.getElementById('registerBtn')?.addEventListener('click', showRegister);
document.getElementById('loginForm')?.addEventListener('submit', login);
document.getElementById('registerForm')?.addEventListener('submit', register);
document.getElementById('logoutBtn')?.addEventListener('click', logout);
document.getElementById('cartBtn')?.addEventListener('click', showCart);
document.getElementById('checkoutForm')?.addEventListener('submit', checkout); 
document.getElementById('sortItemsSelect')?.addEventListener('change', (e) => sortItems(e.target.value));
document.getElementById('userDashboardBtn')?.addEventListener('click', () => showModal('profileModal')); 

// Event listeners Profile
document.getElementById('editProfileBtn')?.addEventListener('click', showProfileEditModal); 
document.getElementById('profileEditForm')?.addEventListener('submit', saveProfile); 

// Event listeners Filter Pesanan BARU
document.getElementById('filterAllBtn')?.addEventListener('click', () => applyOrderFilter('all'));
document.getElementById('filterPendingBtn')?.addEventListener('click', () => applyOrderFilter('pending'));
document.getElementById('filterProcessingBtn')?.addEventListener('click', () => applyOrderFilter('processing'));
document.getElementById('filterCompletedBtn')?.addEventListener('click', () => applyOrderFilter('completed'));
document.getElementById('filterCancelledBtn')?.addEventListener('click', () => applyOrderFilter('cancelled'));


// Event listeners modal 
document.getElementById('closeLoginModalBtn')?.addEventListener('click', () => closeModal('loginModal'));
document.getElementById('closeRegisterModalBtn')?.addEventListener('click', () => closeModal('registerModal'));
document.getElementById('closeCartModalBtn')?.addEventListener('click', () => closeModal('cartModal'));
document.getElementById('closePurchaseConfirmModalBtn')?.addEventListener('click', () => closeModal('purchaseConfirmModal'));
document.getElementById('closePurchaseConfirmModalBtn2')?.addEventListener('click', () => closeModal('purchaseConfirmModal'));
document.getElementById('closeOrderDetailModalBtn')?.addEventListener('click', () => closeModal('orderDetailModal')); 
document.getElementById('closeItemModalBtn')?.addEventListener('click', () => closeModal('itemModal')); 
document.getElementById('closeProfileModalBtn')?.addEventListener('click', () => closeModal('profileModal')); 
document.getElementById('closeProfileEditModalBtn')?.addEventListener('click', () => closeModal('profileEditModal')); 

document.getElementById('toRegisterLink')?.addEventListener('click', (e) => { e.preventDefault(); closeModal('loginModal'); showRegister(); });
document.getElementById('toLoginLink')?.addEventListener('click', (e) => { e.preventDefault(); closeModal('registerModal'); showLogin(); });