// controllers/prendaController.js
const mongoose = require('mongoose');
const Prenda = require('../models/Prenda');
const Outfit = require('../models/Outfit');
const fs = require('fs');
const path = require('path');

// OBTENER PRENDAS DEL USUARIO
exports.obtenerPrendas = async (req, res) => {
    try {
        const { userId } = req.query;
        if (!userId) return res.status(400).json({ success: false, message: 'Usuario no identificado' });

        const prendas = await Prenda.find({ usuario: userId }).sort({ createdAt: -1 });
        res.json({ success: true, prendas });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Error al obtener prendas' });
    }
};

// SUBIR PRENDA VINCULADA AL USUARIO (PERMANENTE EN MONGODB)
exports.crearPrenda = async (req, res) => {
    try {
        const { nombre, categoria, color, userId } = req.body;
        if (!userId) return res.status(400).json({ success: false, message: 'Sesión no válida' });
        if (!req.file) return res.status(400).json({ success: false, message: 'Debes seleccionar una imagen' });

        // Convertir archivo a cadena Base64 permanente
        const imagenBase64 = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;

        const nuevaPrenda = new Prenda({
            usuario: userId,
            nombre,
            categoria,
            color: color.toLowerCase(),
            imagen: imagenBase64
        });

        await nuevaPrenda.save();
        res.status(201).json({ success: true, message: 'Prenda añadida a tu clóset', prenda: nuevaPrenda });
    } catch (error) {
        console.error('Error al guardar prenda:', error);
        res.status(500).json({ success: false, message: 'Error al guardar la prenda' });
    }
};

// MODIFICAR PRENDA
exports.actualizarPrenda = async (req, res) => {
    try {
        const { id } = req.params;
        const datos = {
            nombre: req.body.nombre,
            categoria: req.body.categoria,
            color: req.body.color?.toLowerCase()
        };

        if (req.file) {
            datos.imagen = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
        }

        const prenda = await Prenda.findByIdAndUpdate(id, datos, { new: true });
        res.json({ success: true, message: 'Prenda actualizada', prenda });
    } catch (error) {
        console.error('Error al actualizar prenda:', error);
        res.status(500).json({ success: false, message: 'Error al actualizar prenda' });
    }
};

// ELIMINAR PRENDA Y OUTFITS QUE LA CONTENGAN (DELETE /api/prendas/:id)
exports.eliminarPrenda = async (req, res) => {
    try {
        const { id } = req.params;

        // 1. Validar que el ID tenga formato válido de MongoDB ObjectId
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: 'ID de prenda no válido' });
        }

        // 2. Validar propiedad (IDOR) si se recibe userId por query o body
        const userId = req.query.userId || req.body?.userId;
        if (userId && !mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({ success: false, message: 'ID de usuario no válido' });
        }

        const filtroPrenda = userId ? { _id: id, usuario: userId } : { _id: id };

        const prendaEliminada = await Prenda.findOneAndDelete(filtroPrenda);
        if (!prendaEliminada) {
            return res.status(404).json({
                success: false,
                message: 'Prenda no encontrada o no tienes permisos para eliminarla'
            });
        }

        const idObjeto = new mongoose.Types.ObjectId(id);

        // 3. Elimina cualquier outfit DEL MISMO USUARIO que contenga esta prenda
        const resultadoOutfits = await Outfit.deleteMany({
            usuario: prendaEliminada.usuario,
            $or: [
                { items: { $in: [id, idObjeto] } },
                { prendas: { $in: [id, idObjeto] } }
            ]
        });

        // 4. Limpia también outfits huérfanos del usuario que ya no tengan prendas válidas
        const todosOutfits = await Outfit.find({ usuario: prendaEliminada.usuario }).populate('items');
        let huerfanosBorrados = 0;
        for (const out of todosOutfits) {
            if (!out.items || out.items.length === 0) {
                await Outfit.findByIdAndDelete(out._id);
                huerfanosBorrados++;
            }
        }

        const totalBorrados = resultadoOutfits.deletedCount + huerfanosBorrados;

        console.log('--- ELIMINACIÓN EN CASCADA ---');
        console.log('Prenda borrada:', id, '| Outfits borrados:', totalBorrados);

        const mensaje = totalBorrados > 0
            ? `Prenda eliminada junto con ${totalBorrados} outfit(s) asociado(s) 🗑️`
            : 'Prenda eliminada correctamente 🗑️';

        res.json({
            success: true,
            message: mensaje
        });
    } catch (error) {
        console.error('Error al eliminar prenda:', error);
        res.status(500).json({ success: false, message: 'Error al eliminar la prenda' });
    }
};

// GUARDAR OUTFIT (POST /api/prendas/outfits)
exports.guardarOutfit = async (req, res) => {
    try {
        const { userId, usuario, items, tipo, nombre } = req.body;

        const nuevoOutfit = new Outfit({
            usuario: usuario || userId,
            nombre: nombre && nombre.trim() !== '' ? nombre.trim() : `Outfit (${items.length} prendas)`,
            tipo: tipo || 'favorito',
            items
        });

        await nuevoOutfit.save();
        res.status(201).json({
            success: true,
            message: 'Outfit guardado en Favoritos 💖',
            outfit: nuevoOutfit
        });
    } catch (error) {
        console.error('Error al guardar outfit:', error);
        res.status(500).json({ success: false, message: 'Error al guardar el outfit' });
    }
};

// OBTENER OUTFITS DEL USUARIO (FILTRADOS POR TIPO)
exports.obtenerOutfits = async (req, res) => {
    try {
        const { userId, tipo } = req.query;
        if (!userId) return res.status(400).json({ success: false, message: 'Usuario no identificado' });

        const filtro = { usuario: userId };
        if (tipo) filtro.tipo = tipo;

        const outfits = await Outfit.find(filtro).populate('items').sort({ createdAt: -1 });
        res.json({ success: true, outfits });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Error al obtener combinaciones' });
    }
};

// MODIFICAR OUTFIT (PUT /api/prendas/outfits/:id)
exports.actualizarOutfit = async (req, res) => {
    try {
        const { id } = req.params;
        const datos = {
            items: req.body.items,
            tipo: req.body.tipo || 'favorito'
        };

        if (req.body.nombre && req.body.nombre.trim() !== '') {
            datos.nombre = req.body.nombre.trim();
        }

        const outfit = await Outfit.findByIdAndUpdate(id, datos, { new: true });
        res.json({ success: true, message: 'Outfit actualizado ✨', outfit });
    } catch (error) {
        console.error('Error al actualizar outfit:', error);
        res.status(500).json({ success: false, message: 'Error al actualizar outfit' });
    }
};

// ELIMINAR COMBINACIÓN
exports.eliminarOutfit = async (req, res) => {
    try {
        await Outfit.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: 'Combinación eliminada' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Error al eliminar combinación' });
    }
};