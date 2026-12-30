"use strict";

const express = require("express");
const connectDatabase = require("./config/database");

// Initialisation de l'application Express
const app = express();

// Configuration du port du serveur
const PORT = process.env.PORT || 3000;

// Désactivation de l'en-tête X-Powered-By
app.disable("x-powered-by");

// Middlewares pour traiter les données reçues
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({
    extended: false,
    limit: "10kb"
}));

// Route d'accueil provisoire
app.get("/", (req, res) => {
    res.status(200).json({
        message: "Bienvenue sur l'API du Port de Plaisance Russell"
    });
});

// Route de vérification du serveur
app.get("/api/health", (req, res) => {
    res.status(200).json({
        status: "ok",
        message: "Le serveur fonctionne correctement"
    });
});

// Gestion des routes inexistantes
app.use((req, res) => {
    res.status(404).json({
        error: "Route introuvable"
    });
});

// Fonction asynchrone de démarrage du serveur
async function startServer() {
    try {
        // Connexion à MongoDB avant le démarrage
        await connectDatabase();

        app.listen(PORT, () => {
            console.log("Serveur du Port de Plaisance Russell démarré");
            console.log(`Adresse : http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error("Impossible de démarrer le serveur.");
        process.exit(1);
    }
}

// Démarrage uniquement lors de l'exécution directe
if (require.main === module) {
    startServer();
}

// Exportation de l'application pour les futurs tests
module.exports = app;