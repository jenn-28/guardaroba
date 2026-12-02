// routes/prendaRoutes.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const prendaController = require('../controllers/prendaController');

// Guardar en memoria RAM en lugar de carpeta física (evita que Render borre las fotos)
const storage = multer.memoryStorage();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024 // Límite máximo de 5 MB por imagen
    },
    fileFilter: (req, file, cb) => {
        const tiposPermitidos = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
        if (tiposPermitidos.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Formato no válido. Solo se permiten imágenes JPG, PNG o WEBP.'), false);
        }
    }
});

router.get('/', prendaController.obtenerPrendas);
router.post('/', upload.single('imagen'), prendaController.crearPrenda);
router.put('/:id', upload.single('imagen'), prendaController.actualizarPrenda);
router.delete('/:id', prendaController.eliminarPrenda);

router.get('/outfits', prendaController.obtenerOutfits);
router.post('/outfits', prendaController.guardarOutfit);
router.put('/outfits/:id', prendaController.actualizarOutfit);
router.delete('/outfits/:id', prendaController.eliminarOutfit);

module.exports = router;