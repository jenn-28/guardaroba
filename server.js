const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const path = require('path');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');

// Cargar variables de entorno
dotenv.config();
dotenv.config({ path: './src/.env' });

// Conectar a MongoDB Atlas
connectDB();

const app = express();

// 1. Seguridad en cabeceras HTTP (contentSecurityPolicy en false para permitir imágenes Base64 y estilos inline)
app.use(helmet({
    contentSecurityPolicy: false
}));

// 2. CORS restringido al entorno local o dominio autorizado
app.use(cors({
    origin: process.env.CLIENT_URL || 'http://localhost:3000'
}));

// 3. Parsers con límite de tamaño para evitar saturación de memoria (DoS)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 4. Protección contra Inyección NoSQL compatible con Express 5
app.use((req, res, next) => {
    if (req.body) req.body = mongoSanitize.sanitize(req.body);
    if (req.params) req.params = mongoSanitize.sanitize(req.params);
    if (req.query) {
        for (const key in req.query) {
            if (key.startsWith('$') || key.includes('.')) {
                delete req.query[key];
            } else if (typeof req.query[key] === 'object' && req.query[key] !== null) {
                req.query[key] = mongoSanitize.sanitize(req.query[key]);
            }
        }
    }
    next();
});

// 5. Protección contra ataques de fuerza bruta en autenticación
const authLimiter = rateLimit({
    windowMs: 10 * 60 * 1000, // Ventana de 10 minutos
    max: 10, // Máximo 10 intentos por IP
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Demasiados intentos de acceso. Intenta nuevamente en 15 minutos.'
    }
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// Servir archivos estáticos (HTML, CSS, JS del front)
app.use(express.static(path.join(__dirname, 'public')));

// Usar Rutas de la API
app.use('/api/auth', authRoutes);
app.use('/api/prendas', require('./routes/prendaRoutes'));

// Manejador global de errores (incluye errores de Multer por tamaño o tipo de archivo)
app.use((err, req, res, next) => {
    console.error('Error en el servidor:', err.message);
    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, message: 'La imagen supera el tamaño máximo permitido (5 MB).' });
    }
    res.status(400).json({ success: false, message: err.message || 'Error en la petición.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
});