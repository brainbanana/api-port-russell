"use strict";

const { rateLimit } = require("express-rate-limit");

// Limitation des tentatives de connexion
const loginLimiter = rateLimit({

    // Fenêtre de 15 minutes
    windowMs: 15 * 60 * 1000,

    // Maximum de 5 tentatives par adresse IP
    limit: 5,

    // En-têtes HTTP standard de limitation
    standardHeaders: "draft-8",

    // Désactivation des anciens en-têtes HTTP
    legacyHeaders: false,

    // Les connexions réussies ne sont pas comptabilisées
    skipSuccessfulRequests: true,

    // Code HTTP en cas de dépassement
    statusCode: 429,

    // Message retourné au client
    message: {
        error: "Trop de tentatives de connexion. Veuillez réessayer plus tard."
    }
});

// Exportation du middleware
module.exports = loginLimiter;