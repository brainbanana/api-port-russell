"use strict";

const express = require("express");

const authenticate = require("../middlewares/auth");

const {
    protectAuthenticatedCsrf
} = require("../middlewares/csrf");

const {
    getUsers,
    getUserById,
    createUser,
    updateUser,
    deleteUser
} = require("../controllers/user");


const router = express.Router();


// ==========================================
// PROTECTION DES ROUTES UTILISATEURS
// ==========================================

router.use(authenticate);

router.use(protectAuthenticatedCsrf);


// ==========================================
// CONSULTATION DES UTILISATEURS
// ==========================================

router.get("/", getUsers);

router.get("/:id", getUserById);


// ==========================================
// CREATION D'UN UTILISATEUR
// ==========================================

router.post("/", createUser);


// ==========================================
// MODIFICATION D'UN UTILISATEUR
// ==========================================

router.put("/:id", updateUser);


// ==========================================
// SUPPRESSION D'UN UTILISATEUR
// ==========================================

router.delete("/:id", deleteUser);


// ==========================================
// EXPORTATION DU ROUTEUR
// ==========================================

module.exports = router;