const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const sqlite3 = require('sqlite3').verbose();
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'cafe_secret_key_2024';

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// Serve React app
app.use(express.static(path.join(__dirname, '../frontend/build')));

// Database setup
const db = new sqlite3.Database('./cafe.db');

// Initialize database tables
db.serialize(() => {
  // Users table
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'customer',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Menu items table
  db.run(`CREATE TABLE IF NOT EXISTS menu_items (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    category TEXT NOT NULL,
    image TEXT,
    available BOOLEAN DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Orders table
  db.run(`CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    items TEXT NOT NULL,
    total REAL NOT NULL,
    status TEXT DEFAULT 'pending',
    customer_name TEXT,
    customer_phone TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  )`);

  // Insert sample menu items
  const sampleItems = [
    { id: uuidv4(), name: 'Espresso', description: 'Rich and bold coffee shot', price: 2.95, category: 'Coffee', image: 'https://images.unsplash.com/photo-1578662996442-48f60103fc96?w=400&h=300&fit=crop' },
    { id: uuidv4(), name: 'Cappuccino', description: 'Espresso with steamed milk foam', price: 4.25, category: 'Coffee', image: 'https://images.unsplash.com/photo-1534778101976-62847782c213?w=400&h=300&fit=crop' },
    { id: uuidv4(), name: 'Latte', description: 'Smooth espresso with steamed milk', price: 4.75, category: 'Coffee', image: 'https://images.unsplash.com/photo-1485808191679-5f86510681a2?w=400&h=300&fit=crop' },
    { id: uuidv4(), name: 'Americano', description: 'Espresso with hot water', price: 3.45, category: 'Coffee', image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=400&h=300&fit=crop' },
    { id: uuidv4(), name: 'Iced Coffee', description: 'Cold brew with ice and cream', price: 4.50, category: 'Cold Drinks', image: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?w=400&h=300&fit=crop' },
    { id: uuidv4(), name: 'Frappuccino', description: 'Blended iced coffee drink', price: 5.25, category: 'Cold Drinks', image: 'https://images.unsplash.com/photo-1570197788417-0e82375c9371?w=400&h=300&fit=crop' },
    { id: uuidv4(), name: 'Green Tea Latte', description: 'Matcha with steamed milk', price: 4.95, category: 'Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=400&h=300&fit=crop' },
    { id: uuidv4(), name: 'Chai Latte', description: 'Spiced tea with steamed milk', price: 4.25, category: 'Tea', image: 'https://images.unsplash.com/photo-1571934811356-5cc061b6821f?w=400&h=300&fit=crop' },
    { id: uuidv4(), name: 'Croissant', description: 'Buttery, flaky pastry', price: 3.25, category: 'Pastries', image: 'https://images.unsplash.com/photo-1549007994-cb92caebd54b?w=400&h=300&fit=crop' },
    { id: uuidv4(), name: 'Blueberry Muffin', description: 'Fresh baked with real blueberries', price: 2.95, category: 'Pastries', image: 'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?w=400&h=300&fit=crop' },
    { id: uuidv4(), name: 'Chocolate Cake', description: 'Rich chocolate layer cake', price: 4.95, category: 'Pastries', image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=400&h=300&fit=crop' },
    { id: uuidv4(), name: 'Bagel with Cream Cheese', description: 'Fresh bagel with cream cheese', price: 3.75, category: 'Pastries', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=400&h=300&fit=crop' }
  ];

  sampleItems.forEach(item => {
    db.run(`INSERT OR IGNORE INTO menu_items (id, name, description, price, category, image) VALUES (?, ?, ?, ?, ?, ?)`,
      [item.id, item.name, item.description, item.price, item.category, item.image]);
  });

  // Create admin user
  const adminId = uuidv4();
  const adminPassword = bcrypt.hashSync('admin123', 10);
  db.run(`INSERT OR IGNORE INTO users (id, name, email, password, role) VALUES (?, ?, ?, ?, ?)`,
    [adminId, 'Admin', 'admin@cafe.com', adminPassword, 'admin']);
});

// Auth middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.sendStatus(401);
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
};

// Routes

// Auth routes
app.post('/api/register', async (req, res) => {
  const { name, email, password } = req.body;
  
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const userId = uuidv4();
    
    db.run(`INSERT INTO users (id, name, email, password) VALUES (?, ?, ?, ?)`,
      [userId, name, email, hashedPassword], function(err) {
        if (err) {
          return res.status(400).json({ error: 'Email already exists' });
        }
        
        const token = jwt.sign({ userId, email, role: 'customer' }, JWT_SECRET);
        res.json({ token, user: { id: userId, name, email, role: 'customer' } });
      });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  
  db.get(`SELECT * FROM users WHERE email = ?`, [email], async (err, user) => {
    if (err || !user) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    
    const token = jwt.sign({ userId: user.id, email: user.email, role: user.role }, JWT_SECRET);
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  });
});

// Menu routes
app.get('/api/menu', (req, res) => {
  db.all(`SELECT * FROM menu_items WHERE available = 1 ORDER BY category, name`, (err, items) => {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }
    res.json(items);
  });
});

app.get('/api/menu/categories', (req, res) => {
  db.all(`SELECT DISTINCT category FROM menu_items WHERE available = 1`, (err, categories) => {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }
    res.json(categories.map(c => c.category));
  });
});

// Order routes
app.post('/api/orders', authenticateToken, (req, res) => {
  const { items, total, customerName, customerPhone } = req.body;
  const orderId = uuidv4();
  
  db.run(`INSERT INTO orders (id, user_id, items, total, customer_name, customer_phone) VALUES (?, ?, ?, ?, ?, ?)`,
    [orderId, req.user.userId, JSON.stringify(items), total, customerName, customerPhone], function(err) {
      if (err) {
        return res.status(500).json({ error: 'Server error' });
      }
      res.json({ orderId, message: 'Order placed successfully' });
    });
});

app.get('/api/orders', authenticateToken, (req, res) => {
  let query = `SELECT * FROM orders`;
  let params = [];
  
  if (req.user.role !== 'admin') {
    query += ` WHERE user_id = ?`;
    params.push(req.user.userId);
  }
  
  query += ` ORDER BY created_at DESC`;
  
  db.all(query, params, (err, orders) => {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }
    
    const formattedOrders = orders.map(order => ({
      ...order,
      items: JSON.parse(order.items)
    }));
    
    res.json(formattedOrders);
  });
});

app.put('/api/orders/:id/status', authenticateToken, (req, res) => {
  const { status } = req.body;
  const { id } = req.params;
  
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied' });
  }
  
  db.run(`UPDATE orders SET status = ? WHERE id = ?`, [status, id], function(err) {
    if (err) {
      return res.status(500).json({ error: 'Server error' });
    }
    res.json({ message: 'Order status updated' });
  });
});

// Admin routes
app.post('/api/admin/menu', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied' });
  }
  
  const { name, description, price, category, image } = req.body;
  const itemId = uuidv4();
  
  db.run(`INSERT INTO menu_items (id, name, description, price, category, image) VALUES (?, ?, ?, ?, ?, ?)`,
    [itemId, name, description, price, category, image], function(err) {
      if (err) {
        return res.status(500).json({ error: 'Server error' });
      }
      res.json({ id: itemId, message: 'Menu item added successfully' });
    });
});

app.get('/api/admin/stats', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied' });
  }
  
  const stats = {};
  
  // Get total orders
  db.get(`SELECT COUNT(*) as total FROM orders`, (err, result) => {
    stats.totalOrders = result.total;
    
    // Get total revenue
    db.get(`SELECT SUM(total) as revenue FROM orders WHERE status = 'completed'`, (err, result) => {
      stats.totalRevenue = result.revenue || 0;
      
      // Get pending orders
      db.get(`SELECT COUNT(*) as pending FROM orders WHERE status = 'pending'`, (err, result) => {
        stats.pendingOrders = result.pending;
        
        // Get total customers
        db.get(`SELECT COUNT(*) as customers FROM users WHERE role = 'customer'`, (err, result) => {
          stats.totalCustomers = result.customers;
          res.json(stats);
        });
      });
    });
  });
});

// Serve React app for all non-API routes
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(__dirname, '../frontend/build/index.html'));
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Cafe Management System running on http://localhost:${PORT}`);
  console.log(`📊 Admin Login: admin@cafe.com / admin123`);
});