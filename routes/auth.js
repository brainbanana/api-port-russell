"use strict";

const express = require("express");

// Importation des contrôleurs
const {
    login,
    loginApi,
    logout
} = require("../controllers/auth");

// Importation des middlewares de sécurité
const loginLimiter = require("../middlewares/rateLimit");

const protectCsrf = require("../middlewares/csrf");

const validateTokenRequest =
    require("../middlewares/tokenRequest");

// Création du routeur
const router = express.Router();

// Connexion depuis l'interface web
router.post(
    "/login",
    protectCsrf,
    loginLimiter,
    login
);

// Connexion depuis un client API
router.post(
    "/api/token",
    validateTokenRequest,
    loginLimiter,
    loginApi
);

// Déconnexion de l'interface web
router.post(
    "/logout",
    protectCsrf,
    logout
);

// Exportation du routeur
module.exports = router;