// Entry point for the TECHswap backend server.
// This server handles authentication, role enforcement, price updates, and reporting.
const express = require('express');
const http = require('http');
const cors = require('cors');
const dotenv = require('dotenv');
const socketio = require('socket.io');
const jwt = require('jsonwebtoken');
const { initDb, pool } = require('./config/db');
const os = require('os');

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new socketio.Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Store io instance so controllers can emit live updates.
app.set('io', io);

// CORS - Allow all origins in development
app.use(cors({
  origin: '*',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// Health check endpoint (IMPORTANT for mobile testing)
app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'OK', 
    message: 'TECHswap backend is running',
    timestamp: new Date().toISOString()
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({ 
    message: 'TECHswap API Server',
    version: '1.0.0',
    endpoints: {
      health: '/health',
      auth: '/api/auth',
      prices: '/api/prices',
      reports: '/api/reports'
    }
  });
});

// Routes.
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/prices', require('./routes/priceRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));

// Socket events for pushing live price changes.
io.on('connection', async (socket) => {
  console.log('📱 New socket connection:', socket.id);
  
  // Basic token validation for socket connections.
  const authHeader = socket.handshake.headers.authorization || 
                     socket.handshake.auth?.token || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
  
  if (!token) {
    console.log('❌ Socket disconnected: No token');
    socket.disconnect();
    return;
  }
  
  try {
    jwt.verify(token, process.env.JWT_SECRET || 'supersecretjwtkey');
    console.log('✅ Socket authenticated');
  } catch (err) {
    console.log('❌ Socket disconnected: Invalid token');
    socket.disconnect();
    return;
  }

  // Send current price immediately on connect.
  try {
    const current = await pool.query(
      'SELECT id, buy_price, sell_price, valid_from, valid_until, is_active, created_at FROM price_settings WHERE is_active=TRUE ORDER BY created_at DESC LIMIT 1'
    );
    socket.emit('price:update', current.rows[0] || null);
    console.log('📊 Sent current price to socket:', socket.id);
  } catch (error) {
    console.error('Error fetching price for socket:', error);
  }

  socket.on('disconnect', () => {
    console.log('🔌 Socket disconnected:', socket.id);
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: err.message 
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ 
    error: 'Not found',
    path: req.path 
  });
});

// Helper function to get local IP addresses
function getLocalIPs() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Skip internal and non-IPv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  
  return ips;
}

// Start server after DB init to avoid runtime errors.
const start = async () => {
  try {
    console.log('🔄 Initializing database...');
    await initDb();
    console.log('✅ Database initialized');
    
    const port = process.env.PORT || 4000;
    const localIPs = getLocalIPs();
    
    // Listen on 0.0.0.0 to accept connections from any network interface
    server.listen(port, '0.0.0.0', () => {
      console.log('\n✅ TECHswap Backend Server Started Successfully!\n');
      console.log('━'.repeat(60));
      console.log(`🖥️  Local:           http://localhost:${port}`);
      console.log(`🌐 Network:         http://127.0.0.1:${port}`);
      
      if (localIPs.length > 0) {
        localIPs.forEach(ip => {
          console.log(`📱 Mobile Access:   http://${ip}:${port}`);
        });
      }
      
      console.log('━'.repeat(60));
      console.log(`\n📡 API Endpoints:`);
      console.log(`   Health Check:    http://localhost:${port}/health`);
      console.log(`   Auth:            http://localhost:${port}/api/auth`);
      console.log(`   Prices:          http://localhost:${port}/api/prices`);
      console.log(`   Reports:         http://localhost:${port}/api/reports`);
      console.log('\n🔧 Press Ctrl+C to stop the server\n');
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    process.exit(1);
  }
};

start();