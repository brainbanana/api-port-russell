"use strict";

const express = require("express");

// Importation de la configuration MongoDB
const connectDatabase = require("./config/database");

// Intégration de l'initialisation au démarrage
const { initializeUserLock } = require("./services/userLock");

// Importation des protections HTTP
const configureSecurity = require("./middlewares/security");

// Importation des routes d'authentification
const authRoutes = require("./routes/auth");

// Intégration des routes utilisateurs dans Express
const userRoutes = require("./routes/user");

// Initialisation de l'application Express
const app = express();

// Configuration du port du serveur
const PORT = process.env.PORT || 3000;

// Configuration de la sécurité
// Helmet, Cookie-parser et désactivation de X-Powered-By
configureSecurity(app);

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

// Routes d'authentification
app.use("/", authRoutes);

app.use("/users", userRoutes);

// Gestion des routes inexistantes
app.use((req, res) => {

    res.status(404).json({
        error: "Route introuvable"
    });
});

// Gestionnaire centralisé des erreurs
app.use((error, req, res, next) => {

    // Si les en-têtes ont déjà été envoyés
    if (res.headersSent) {
        return next(error);
    }

    // Données dépassant la taille autorisée
    if (error.type === "entity.too.large") {

        return res.status(413).json({
            error: "La taille des données envoyées est trop importante"
        });
    }

    // Données JSON malformées
    if (error.type === "entity.parse.failed") {

        return res.status(400).json({
            error: "Les données envoyées sont invalides"
        });
    }

    // Autres erreurs HTTP provenant du traitement des requêtes
    const status = error.status || error.statusCode;

    if (
        Number.isInteger(status) &&
        status >= 400 &&
        status < 500
    ) {

        return res.status(status).json({
            error: "Requête invalide"
        });
    }

    // Journalisation interne sans données sensibles
    console.error("Une erreur interne du serveur est survenue.");

    // Réponse générique pour les erreurs internes
    return res.status(500).json({
        error: "Erreur interne du serveur"
    });
});

// Fonction asynchrone de démarrage du serveur
async function startServer() {

    try {

        // Connexion a MongoDB
        await connectDatabase();

        // Initialisation du verrou utilisateur
        await initializeUserLock();

        console.log("Verrou utilisateur initialise.");

        // Demarrage du serveur Express
        app.listen(PORT, () => {

            console.log(
                "Serveur du Port de Plaisance Russell démarré"
            );

            console.log(
                `Adresse : http://localhost:${PORT}`
            );
        });

    } catch (error) {

        console.error(
            "Impossible de démarrer le serveur."
        );

        process.exit(1);
    }
}

// Démarrage uniquement lors de l'exécution directe
if (require.main === module) {

    startServer();
}

// Exportation de l'application pour les tests
module.exports = app;