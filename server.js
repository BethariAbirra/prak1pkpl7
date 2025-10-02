// server.js - Backend Warungin E-Commerce

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs').promises;
const path = require('path');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const PDFDocument = require('pdfkit'); // <--- [PERBAIKAN KRITIS 1: TAMBAH PDFKIT]

const app = express();
const PORT = process.env.PORT || 3000;

// --- KONFIGURASI KRITIS & KEAMANAN (WARUNGIN) ---
const JWT_SECRET = process.env.JWT_SECRET || 'WARUNGIN_SECRET_KEY_12345_SANGAT_RAHASIA';
const SESSION_SECRET = process.env.SESSION_SECRET || 'warungin-session-secret-sembako';

if (JWT_SECRET === 'WARUNGIN_SECRET_KEY_12345_SANGAT_RAHASIA') {
    console.error("❌ FATAL: JWT_SECRET menggunakan default value yang tidak aman. Harap set di file .env.");
}
if (SESSION_SECRET === 'warungin-session-secret-sembako') {
    console.error("❌ FATAL: SESSION_SECRET menggunakan default value yang tidak aman. Harap set di file .env.");
}

// Middleware
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:5173', 
  'http://127.0.0.1:5500', 
  'https://domainmu.com'
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true 
}));

app.use(express.json());
app.use(cookieParser());
app.use(session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: true,
    cookie: { 
        secure: process.env.NODE_ENV === 'production' && process.env.PROTOCOL === 'https',
        httpOnly: true,
        maxAge: 1000 * 60 * 60 * 24 * 7 // 7 hari
    } 
}));

// Rute untuk melayani file statis
app.use(express.static(path.join(__dirname, 'public')));

// Data file paths
const USERS_FILE = path.join(__dirname, 'data', 'users.json');
const ITEMS_FILE = path.join(__dirname, 'data', 'items.json');
const ORDERS_FILE = path.join(__dirname, 'data', 'orders.json');

// --- KATEGORI WARUNGIN BARU ---
const VALID_CATEGORIES = ['rice', 'oil', 'noodle', 'cleaning', 'snack']; 

// --- Fungsi Helper File I/O ---

async function readData(filePath, defaultData = []) {
    try {
        const data = await fs.readFile(filePath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        if (err.code === 'ENOENT') {
            await writeData(filePath, defaultData);
            return defaultData;
        }
        console.error(`[ERROR] Gagal membaca file ${filePath}:`, err);
        throw new Error(`Failed to read data from ${path.basename(filePath)}`);
    }
}

async function writeData(filePath, data) {
    try {
        await fs.writeFile(filePath, JSON.stringify(data, null, 2));
    } catch (err) {
        console.error(`[ERROR] Gagal menulis ke file ${filePath}:`, err);
        throw new Error(`Failed to write data to ${path.basename(filePath)}`);
    }
}

// Helper untuk format Rupiah di server (untuk Resi)
function formatRupiah(number) {
    if (isNaN(number) || number === null) return 'Rp 0';
    return 'Rp ' + parseFloat(number).toLocaleString('id-ID');
}


// --- Inisialisasi Data Awal (WARUNGIN) ---
async function ensureDataFiles() {
    try {
        await fs.mkdir('data', { recursive: true });
        
        // Data Awal Produk Sembako
        await readData(ITEMS_FILE, [
            { id: 101, category: 'rice', name: 'Beras Cap Mawar 5kg', price: 65000, description: 'Beras pulen kualitas premium.', image: 'https://placehold.co/300x200/FF5722/FFFFFF/png?text=Beras+5kg', originalPrice: 70000, badge: 'PROMO' },
            { id: 102, category: 'oil', name: 'Minyak Goreng 2L', price: 32500, description: 'Minyak sawit murni, harga hemat.', image: 'https://placehold.co/300x200/FFC107/333333/png?text=Minyak+Goreng' },
            { id: 103, category: 'noodle', name: 'Mie Instan Rasa Soto (Dus)', price: 125000, description: 'Satu dus isi 40 bungkus mie instan.', image: 'https://placehold.co/300x200/F44336/FFFFFF/png?text=Mie+Instan' },
            { id: 104, category: 'cleaning', name: 'Deterjen Bubuk 1kg', price: 28000, description: 'Deterjen anti noda, wangi segar.', image: 'https://placehold.co/300x200/03A9F4/FFFFFF/png?text=Deterjen' },
            { id: 105, category: 'snack', name: 'Kopi Bubuk Premium 100gr', price: 15000, description: 'Kopi hitam bubuk, aroma kuat.', image: 'https://placehold.co/300x200/795548/FFFFFF/png?text=Kopi' }
        ]);
        
        await readData(ORDERS_FILE, []);
        
        const existingUsers = await readData(USERS_FILE, []);
        if (existingUsers.length === 0) {
            const defaultAdmin = { id: 1, username: 'AdminWarung', email: 'admin@warungin.com', password: await bcrypt.hash('warungin123', 10), role: 'admin', createdAt: new Date().toISOString() };
            await writeData(USERS_FILE, [defaultAdmin]);
            console.log(`[WARUNGIN SERVER] Admin Credentials: admin@warungin.com / warungin123`);
        }
        
        console.log("[WARUNGIN SERVER] Data files initialized.");
        
    } catch (err) {
        console.error('❌ Failed to initialize data directory or files:', err);
        process.exit(1);
    }
}

// --- Middleware Otentikasi & Otorisasi ---
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ error: 'Authentication token required.' });
    }
    
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Invalid or expired token.' });
        }
        req.user = { id: user.id, username: user.username, role: user.role }; 
        next();
    });
}

function checkAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Admin access required.' });
    }
    next();
}

function ensureCart(req, res, next) {
    // Memastikan keranjang diinisialisasi untuk user yang terotentikasi
    if (req.user && !req.session.cart) req.session.cart = [];
    next();
}

// ===================================
// RUTE AUTENTIKASI & PROFIL UPDATE
// ===================================

app.post('/api/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;
        if (!username || !email || !password) {
            return res.status(400).json({ error: 'Semua field (username, email, password) wajib diisi.' });
        }
        
        const users = await readData(USERS_FILE);
        const existingUser = users.find(u => u.email === email || u.username === username);
        if (existingUser) {
            return res.status(400).json({ error: 'Email atau Username sudah terdaftar.' });
        }
        
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = { id: Date.now(), username, email, password: hashedPassword, role: 'user', createdAt: new Date().toISOString() };
        users.push(newUser);
        await writeData(USERS_FILE, users);
        
        res.status(201).json({ message: 'Pendaftaran berhasil. Silakan login.' });
    } catch (err) {
        console.error('Error during registration:', err);
        res.status(500).json({ error: 'Server error: Gagal mendaftarkan pengguna.' });
    }
});

app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'Email dan password wajib diisi.' });
        }
        
        const users = await readData(USERS_FILE);
        const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());
        
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(400).json({ error: 'Email atau password salah.' });
        }
        
        req.session.regenerate(err => {
            if (err) {
                console.error('Error regenerating session:', err);
                return res.status(500).json({ error: 'Gagal membuat sesi baru saat login.' });
            }
            
            const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '1d' });
            
            // Inisialisasi keranjang
            req.session.cart = req.session.cart || []; 
            
            res.json({ message: 'Login berhasil', token, user: { id: user.id, username: user.username, email: user.email, role: user.role } });
        });
    } catch (err) {
        console.error('Error during login:', err);
        res.status(500).json({ error: 'Server error: Gagal melakukan login.' });
    }
});

app.get('/api/user', authenticateToken, (req, res) => {
    res.json({ user: req.user });
});

app.put('/api/profile', authenticateToken, async (req, res) => {
    try {
        const { username, email, password } = req.body;
        const userId = req.user.id;
        
        if (!username || !email) {
            return res.status(400).json({ error: 'Username dan email wajib diisi.' });
        }

        const users = await readData(USERS_FILE);
        const userIndex = users.findIndex(u => u.id === userId);

        if (userIndex === -1) {
            return res.status(404).json({ error: 'User tidak ditemukan.' });
        }
        
        const currentUser = users[userIndex];

        // Cek duplikasi username/email oleh user lain
        const existingUser = users.find(u => 
            u.id !== userId && (u.email === email || u.username === username)
        );
        if (existingUser) {
            return res.status(400).json({ error: 'Email atau Username sudah digunakan oleh pengguna lain.' });
        }
        
        let hashedPassword = currentUser.password;
        if (password) {
            if (password.length < 6) {
                return res.status(400).json({ error: 'Password minimal 6 karakter.' });
            }
            hashedPassword = await bcrypt.hash(password, 10);
        }
        
        const updatedUser = { 
            ...currentUser, 
            username, 
            email, 
            password: hashedPassword,
            updatedAt: new Date().toISOString()
        };

        users[userIndex] = updatedUser;
        await writeData(USERS_FILE, users);
        
        res.json({ 
            message: 'Profil berhasil diperbarui.', 
            user: { id: updatedUser.id, username: updatedUser.username, email: updatedUser.email, role: updatedUser.role } 
        });

    } catch (err) {
        console.error('Error during profile update:', err);
        res.status(500).json({ error: 'Server error: Gagal memperbarui profil.' });
    }
});


// =====================
// RUTE PRODUK (ITEMS)
// =====================

app.get('/api/items', async (req, res) => {
    try {
        const items = await readData(ITEMS_FILE);
        const { category, search } = req.query;
        let filteredItems = items;
        
        if (category) {
            filteredItems = filteredItems.filter(item => item.category?.toLowerCase() === category.toLowerCase());
        }

        if (search) {
            const searchTerm = search.toLowerCase();
            filteredItems = filteredItems.filter(item => 
                item.name.toLowerCase().includes(searchTerm) || 
                item.description.toLowerCase().includes(searchTerm)
            );
        }

        res.json(filteredItems);
    } catch (err) {
        console.error('Error fetching items:', err);
        res.status(500).json({ error: 'Server error: Gagal memuat produk.' });
    }
});

app.get('/api/items/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) return res.status(400).json({ error: 'ID produk tidak valid.' });
        
        const items = await readData(ITEMS_FILE);
        const item = items.find(i => i.id === id);
        
        if (!item) return res.status(404).json({ error: 'Produk tidak ditemukan' });
        res.json(item);
    } catch (err) {
        console.error('Error fetching item by ID:', err);
        res.status(500).json({ error: 'Server error: Gagal memuat detail produk.' });
    }
});

app.post('/api/items', authenticateToken, checkAdmin, async (req, res) => {
    try {
        const { category, name, price, description, image, originalPrice, badge } = req.body;
        if (!category || !name || !price || isNaN(parseFloat(price))) {
            return res.status(400).json({ error: 'Kategori, nama, dan harga wajib diisi dan harga harus berupa angka.' });
        }
        
        const lowerCategory = category.toLowerCase();
        if (!VALID_CATEGORIES.includes(lowerCategory)) {
            return res.status(400).json({ error: `Kategori tidak valid. Pilihan: ${VALID_CATEGORIES.join(', ')}.` });
        }
        
        const items = await readData(ITEMS_FILE);
        
        let finalOriginalPrice = undefined;
        if (originalPrice !== null && originalPrice !== undefined && originalPrice !== '' && !isNaN(parseFloat(originalPrice))) {
            finalOriginalPrice = parseFloat(originalPrice);
        }

        const newItem = { 
            id: Date.now(), 
            category: lowerCategory, 
            name, 
            price: parseFloat(price), 
            description: description || '', 
            image: image || 'https://placehold.co/300x200?text=SEMBAKO', // Placeholder Warungin
            originalPrice: finalOriginalPrice,
            badge: badge || '',
            createdAt: new Date().toISOString() 
        };
        items.push(newItem);
        await writeData(ITEMS_FILE, items);
        res.status(201).json({ message: 'Produk berhasil ditambahkan', item: newItem });
    } catch (err) {
        console.error('Error adding item:', err);
        res.status(500).json({ error: 'Server error: Gagal menambah produk.' });
    }
});

app.put('/api/items/:id', authenticateToken, checkAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) return res.status(400).json({ error: 'ID produk tidak valid.' });
        
        const items = await readData(ITEMS_FILE);
        const itemIndex = items.findIndex(i => i.id === id);
        
        if (itemIndex === -1) return res.status(404).json({ error: 'Produk tidak ditemukan' });
        
        const { category, name, price, description, image, originalPrice, badge } = req.body;
        
        if (!category || !name || !price || isNaN(parseFloat(price))) {
            return res.status(400).json({ error: 'Kategori, nama, dan harga wajib diisi dan harga harus berupa angka.' });
        }
        
        const lowerCategory = category.toLowerCase();
        if (!VALID_CATEGORIES.includes(lowerCategory)) {
            return res.status(400).json({ error: `Kategori tidak valid. Pilihan: ${VALID_CATEGORIES.join(', ')}.` });
        }

        let finalOriginalPrice;
        if (originalPrice === null || originalPrice === undefined || originalPrice === '') {
            finalOriginalPrice = undefined; 
        } else if (!isNaN(parseFloat(originalPrice))) {
            finalOriginalPrice = parseFloat(originalPrice);
        } else {
            return res.status(400).json({ error: 'Harga asli harus berupa angka atau kosong/null.' });
        }

        items[itemIndex] = { 
            ...items[itemIndex], 
            category: lowerCategory, 
            name, 
            price: parseFloat(price), 
            description: description || items[itemIndex].description, 
            image: image || items[itemIndex].image, 
            originalPrice: finalOriginalPrice, 
            badge: badge || items[itemIndex].badge,
            updatedAt: new Date().toISOString() 
        };
        await writeData(ITEMS_FILE, items);
        res.json({ message: 'Produk berhasil diperbarui', item: items[itemIndex] });
    } catch (err) {
        console.error('Error updating item:', err);
        res.status(500).json({ error: 'Server error: Gagal memperbarui produk.' });
    }
});

app.delete('/api/items/:id', authenticateToken, checkAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) return res.status(400).json({ error: 'ID produk tidak valid.' });
        
        const items = await readData(ITEMS_FILE);
        const itemIndex = items.findIndex(i => i.id === id);
        
        if (itemIndex === -1) return res.status(404).json({ error: 'Produk tidak ditemukan' });
        
        items.splice(itemIndex, 1);
        await writeData(ITEMS_FILE, items);
        res.json({ message: 'Produk berhasil dihapus.' });
    } catch (err) {
        console.error('Error deleting item:', err);
        res.status(500).json({ error: 'Server error: Gagal menghapus produk.' });
    }
});


// ===================================
// RUTE KERANJANG (CART)
// ===================================

app.post('/api/cart/add', authenticateToken, ensureCart, async (req, res) => {
    try {
        const { item } = req.body;
        if (!item || !item.id || !item.name || !item.price) {
            return res.status(400).json({ error: 'Data item tidak lengkap.' });
        }
        
        const cart = req.session.cart;
        const existingItem = cart.find(cartItem => cartItem.id === item.id);
        
        if (existingItem) {
            existingItem.quantity += 1;
        } else {
            const itemData = { 
                id: item.id, 
                name: item.name, 
                price: item.price, 
                image: item.image,
                category: item.category,
                quantity: 1 
            };
            cart.push(itemData);
        }
        
        res.json({ message: `${item.name} added to cart.`, cart });
    } catch (err) {
        console.error('Error adding to cart:', err);
        res.status(500).json({ error: 'Server error: Gagal menambahkan item ke keranjang.' });
    }
});

app.get('/api/cart', authenticateToken, ensureCart, (req, res) => {
    res.json({ cart: req.session.cart });
});

app.put('/api/cart/update', authenticateToken, ensureCart, (req, res) => {
    const { itemId, change } = req.body;
    const cart = req.session.cart;
    
    if (!itemId || isNaN(parseInt(change))) {
        return res.status(400).json({ error: 'ID item dan perubahan kuantitas wajib diisi.' });
    }
    
    const item = cart.find(cartItem => cartItem.id === itemId);
    
    if (item) {
        item.quantity += change;
        if (item.quantity <= 0) {
            req.session.cart = cart.filter(cartItem => cartItem.id !== itemId);
        }
        res.json({ message: 'Cart updated.', cart: req.session.cart });
    } else {
        res.status(404).json({ error: 'Item not found in cart.' });
    }
});

app.delete('/api/cart/remove/:itemId', authenticateToken, ensureCart, (req, res) => {
    const itemId = parseInt(req.params.itemId);
    if (isNaN(itemId)) return res.status(400).json({ error: 'ID item tidak valid.' });
    
    const initialLength = req.session.cart.length;
    req.session.cart = req.session.cart.filter(item => item.id !== itemId);
    
    if (req.session.cart.length === initialLength) {
        return res.status(404).json({ error: 'Item not found in cart.' });
    }
    
    res.json({ message: 'Item removed from cart.', cart: req.session.cart });
});


// ===================================
// RUTE CHECKOUT (COD FINAL)
// ===================================
app.post('/api/checkout', authenticateToken, ensureCart, async (req, res) => {
    try {
        const { receiverName, email, phone, province, city, district, address, notes } = req.body; 
        const cartItems = req.session.cart;
        
        if (!cartItems || cartItems.length === 0) {
            return res.status(400).json({ error: 'Keranjang belanja kosong.' });
        }
        
        if (!receiverName || !email || !address || !phone || !province || !city || !district) {
            return res.status(400).json({ error: 'Data pemesan dan alamat lengkap wajib diisi.' });
        }
        
        const allItems = await readData(ITEMS_FILE);
        let totalAmount = 0;
        const validatedItems = [];
        
        for (const item of cartItems) {
            const foundItem = allItems.find(i => i.id === item.id);
            if (!foundItem) {
                return res.status(404).json({ error: `Produk dengan ID ${item.id} tidak ditemukan di katalog.` });
            }
            const currentPrice = foundItem.price; 
            totalAmount += currentPrice * item.quantity;
            
            validatedItems.push({ 
                itemId: foundItem.id, 
                name: foundItem.name, 
                price: currentPrice, 
                quantity: item.quantity,
                category: foundItem.category
            });
        }
        
        const orders = await readData(ORDERS_FILE);
        const newOrder = { 
            id: Date.now(), 
            userId: req.user.id, 
            username: req.user.username, 
            receiverName,
            contactEmail: email, // Simpan email kontak
            contactPhone: phone, 
            deliveryProvince: province, 
            deliveryCity: city,
            deliveryDistrict: district,
            deliveryAddress: address, 
            notes: notes || '',
            items: validatedItems, 
            totalAmount: parseFloat(totalAmount.toFixed(2)),
            status: 'pending', 
            paymentMethod: 'COD',
            createdAt: new Date().toISOString() 
        };
        orders.push(newOrder);
        await writeData(ORDERS_FILE, orders);

        req.session.cart = [];

        res.status(201).json({ message: 'Pesanan COD berhasil dibuat.', order: newOrder });
    } catch (err) {
        console.error('Error during checkout:', err);
        res.status(500).json({ error: 'Terjadi kesalahan server saat checkout.' });
    }
});


// =====================
// RUTE PESANAN (ORDERS)
// =====================

app.get('/api/orders/all', authenticateToken, checkAdmin, async (req, res) => {
    try {
        let orders = await readData(ORDERS_FILE);
        const { search } = req.query; 

        if (search) {
            const searchTerm = search.toLowerCase();
            orders = orders.filter(order =>
                order.id.toString().includes(searchTerm) ||
                order.username?.toLowerCase().includes(searchTerm) ||
                order.receiverName?.toLowerCase().includes(searchTerm) ||
                order.deliveryCity?.toLowerCase().includes(searchTerm)
            );
        }

        res.json(orders);
    } catch (err) {
        console.error('Error fetching all orders:', err);
        res.status(500).json({ error: 'Terjadi kesalahan server saat memuat semua pesanan.' });
    }
});

app.get('/api/orders', authenticateToken, async (req, res) => {
    try {
        const orders = await readData(ORDERS_FILE);
        const userOrders = orders.filter(order => order.userId === req.user.id);
        res.json(userOrders);
    } catch (err) {
        console.error('Error fetching user orders:', err);
        res.status(500).json({ error: 'Terjadi kesalahan server saat memuat pesanan pengguna.' });
    }
});

app.put('/api/orders/:id/status', authenticateToken, checkAdmin, async (req, res) => {
    try {
        const orderId = parseInt(req.params.id);
        const { status } = req.body;
        
        if (isNaN(orderId)) return res.status(400).json({ error: 'ID order tidak valid.' });
        if (!status) return res.status(400).json({ error: 'Status wajib diisi.' });

        const orders = await readData(ORDERS_FILE);
        const orderIndex = orders.findIndex(o => o.id === orderId);

        if (orderIndex === -1) return res.status(404).json({ error: 'Order not found.' });

        const validStatuses = ['pending', 'processing', 'completed', 'cancelled'];
        const lowerStatus = status.toLowerCase();
        
        if (!validStatuses.includes(lowerStatus)) {
            return res.status(400).json({ error: `Invalid status provided. Must be one of: ${validStatuses.join(', ')}.` });
        }

        orders[orderIndex].status = lowerStatus;
        orders[orderIndex].updatedAt = new Date().toISOString();
        
        await writeData(ORDERS_FILE, orders);
        res.json({ message: `Order #${orderId} status updated to ${lowerStatus}.`, order: orders[orderIndex] });

    } catch (err) {
        console.error('Error updating order status:', err);
        res.status(500).json({ error: 'Server error when updating status.' });
    }
});

// ===================================
// RUTE DOWNLOAD RESI (PDF) - DIPERBAIKI TOTAL
// ===================================
app.get('/api/orders/:id/receipt', authenticateToken, async (req, res) => {
    try {
        const orderId = parseInt(req.params.id);
        if (isNaN(orderId)) return res.status(400).json({ error: 'ID order tidak valid.' });

        const orders = await readData(ORDERS_FILE);
        const order = orders.find(o => o.id === orderId);

        if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });

        if (order.userId !== req.user.id && req.user.role !== 'admin') {
             return res.status(403).json({ error: 'Anda tidak memiliki akses ke resi ini.' });
        }

        // --- Konfigurasi Header untuk PDF ---
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="Resi_Warungin_${order.id}.pdf"`); 

        // Inisialisasi PDF
        const doc = new PDFDocument({ size: 'A4', margin: 50 });
        doc.pipe(res);

        // --- LOGIKA GENERASI PDF DIMULAI ---
        
        const drawLine = (y) => {
            doc.strokeColor("#aaaaaa")
               .lineWidth(1)
               .moveTo(50, y)
               .lineTo(550, y)
               .stroke();
        };

        const formatRupiahServer = (number) => {
            if (isNaN(number) || number === null) return 'Rp 0';
            return 'Rp ' + parseFloat(number).toLocaleString('id-ID');
        };

        // Header
        doc.fontSize(20).text('WARUNGIN - RESI PESANAN', { align: 'center' });
        doc.fontSize(10).text(`Order ID: #${order.id} | Tanggal: ${new Date(order.createdAt).toLocaleDateString('id-ID')}`, { align: 'center' });
        drawLine(100);

        // Info Pengiriman
        let y = 120;
        doc.fontSize(12).font('Helvetica-Bold').text('Info Pengiriman:', 50, y);
        doc.font('Helvetica').fontSize(10);
        y += 15;
        // Penanganan nilai null/undefined (Defensive Coding)
        doc.text(`Penerima: ${order.receiverName || '-'} (HP: ${order.contactPhone || '-'})`, 50, y);
        y += 15;
        doc.text(`Email: ${order.contactEmail || '-'}`, 50, y); 
        y += 15;
        
        const fullAddress = `${order.deliveryAddress || ''}, ${order.deliveryDistrict || ''}, ${order.deliveryCity || ''}, ${order.deliveryProvince || ''}`;
        doc.text(`Alamat: ${fullAddress}`, 50, y); 
        y += 15;
        doc.text(`Status: ${order.status.toUpperCase()} | Metode: ${order.paymentMethod}`, 50, y);
        drawLine(y + 20);

        // Detail Item
        y += 30;
        doc.fontSize(12).font('Helvetica-Bold').text('Detail Item:', 50, y);
        doc.font('Helvetica').fontSize(10);
        y += 15;

        // Table Header
        doc.text('Nama Item', 50, y)
           .text('Qty', 350, y)
           .text('Harga Satuan', 400, y, { width: 80, align: 'right' })
           .text('Subtotal', 480, y, { width: 70, align: 'right' });
        drawLine(y + 12);
        y += 15;

        // Table Rows
        order.items.forEach(item => {
            doc.text(item.name || '-', 50, y, { width: 300 })
               .text((item.quantity || 0).toString(), 350, y)
               .text(formatRupiahServer(item.price), 400, y, { width: 80, align: 'right' })
               .text(formatRupiahServer(item.price * item.quantity), 480, y, { width: 70, align: 'right' });
            y += 15;
        });

        // Total
        drawLine(y + 10);
        y += 20;
        doc.fontSize(14).font('Helvetica-Bold').text('TOTAL PEMBAYARAN:', 50, y);
        doc.text(formatRupiahServer(order.totalAmount), 480, y, { width: 70, align: 'right' });
        
        // Footer
        doc.fontSize(8).text('Terima kasih telah berbelanja di Warungin. Siapkan pembayaran COD Anda.', 50, 750, { align: 'center' });

        // Finalize the PDF dan mengakhiri stream respons
        doc.end();

    } catch (err) {
        console.error('❌ Server Crash Error saat membuat PDF:', err.stack);
        
        if (!res.headersSent) {
            res.status(500).json({ error: 'Terjadi kesalahan server saat membuat resi PDF. Cek log server.' });
        }
    }
});


// =====================
// RUTE TAMPILAN HTML
// =====================
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/admin.html', authenticateToken, checkAdmin, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// =====================
// ERROR HANDLER GLOBAL
// =====================
app.use((err, req, res, next) => {
    console.error('Unhandled Error:', err.stack);
    if (res.headersSent) {
        return next(err);
    }
    res.status(500).json({ error: 'Terjadi kesalahan internal server yang tidak terduga.' });
});


// =====================
// SERVER START (WARUNGIN)
// =====================
async function startServer() {
    await ensureDataFiles();
    app.listen(PORT, () => {
        console.log(`[WARUNGIN SERVER] 🟢 . email : admin@warungin.com / warungin123.... Running on port ${PORT}`);
        console.log(`Visit http://localhost:${PORT}`);
    });
}

startServer();