"use strict";

const mongoose = require("mongoose");
const readline = require("node:readline/promises");
const { Writable } = require("node:stream");

const connectDatabase = require("../config/database");
const User = require("../models/user");

// Vérification du nom de la base de données
const EXPECTED_DATABASE = "port_russell";

// Fonction principale
async function createAdmin() {

    let rl;
    let muted = false;

    try {

        // Vérification du terminal interactif
        if (!process.stdin.isTTY || !process.stdout.isTTY) {

            throw new Error(
                "Un terminal interactif est obligatoire."
            );
        }

        // Connexion à MongoDB
        await connectDatabase();

        // Vérification de la base utilisée
        if (mongoose.connection.name !== EXPECTED_DATABASE) {

            throw new Error(
                "La base de données utilisée est incorrecte."
            );
        }

        // Vérification de l'existence de l'index unique
        await User.init();

        // Vérification des utilisateurs existants
        const nombreUtilisateurs =
            await User.countDocuments();

        if (nombreUtilisateurs > 0) {

            console.log(
                "Un compte utilisateur existe déjà."
            );

            console.log(
                "La création initiale est annulée."
            );

            return;
        }

        // Flux de sortie permettant de masquer le mot de passe
        const output = new Writable({

            write(chunk, encoding, callback) {

                if (!muted) {

                    process.stdout.write(
                        chunk,
                        encoding
                    );
                }

                callback();
            }
        });

        // Interface de saisie interactive
        rl = readline.createInterface({

            input: process.stdin,
            output: output,
            terminal: true,
            historySize: 0
        });

        // Gestion de l'annulation avec Ctrl + C
        const abortController = new AbortController();

        rl.on("SIGINT", () => {

            abortController.abort();
        });

        const options = {
            signal: abortController.signal
        };

        // Fonction de saisie masquée
        async function questionSecrete(message) {

            process.stdout.write(message);

            muted = true;

            try {

                return await rl.question("", options);

            } finally {

                muted = false;

                process.stdout.write("\n");
            }
        }

        console.log("");
        console.log(
            "=== Création du premier compte Russell ==="
        );
        console.log("");

        // Saisie des informations
        const name = (
            await rl.question(
                "Nom de l'utilisateur : ",
                options
            )
        ).trim();

        const email = (
            await rl.question(
                "Adresse e-mail : ",
                options
            )
        ).trim().toLowerCase();

        // Saisie masquée du mot de passe
        const password = await questionSecrete(
            "Mot de passe : "
        );

        const confirmation = await questionSecrete(
            "Confirmer le mot de passe : "
        );

        // Vérification de la confirmation
        if (password !== confirmation) {

            throw new Error(
                "Les mots de passe ne correspondent pas."
            );
        }

        // Vérification de la longueur minimale
        if (password.length < 12) {

            throw new Error(
                "Le mot de passe doit contenir au moins 12 caractères."
            );
        }

        // Vérification de la limite bcrypt
        if (Buffer.byteLength(password, "utf8") > 72) {

            throw new Error(
                "Le mot de passe ne doit pas dépasser 72 octets."
            );
        }

        // Création du document utilisateur
        const user = new User({

            name,
            email,
            password
        });

        // Validation des données
        await user.validate();

        // Nouvelle vérification avant l'enregistrement
        if (await User.countDocuments() > 0) {

            throw new Error(
                "Un utilisateur existe déjà."
            );
        }

        // Enregistrement avec hachage automatique bcrypt
        await user.save();

        // Confirmation sans afficher le mot de passe
        console.log("");
        console.log(
            "Compte utilisateur créé avec succès."
        );

        console.log(`Identifiant : ${user._id}`);
        console.log(`Nom : ${user.name}`);
        console.log(`Adresse e-mail : ${user.email}`);

    } catch (error) {

        if (error.name === "AbortError") {

            console.error(
                "Création annulée par l'utilisateur."
            );

        } else if (error.name === "ValidationError") {

            console.error(
                "Les informations saisies sont invalides."
            );

        } else if (error.code === 11000) {

            console.error(
                "Cette adresse e-mail est déjà utilisée."
            );

        } else {

            console.error(
                "Impossible de créer le compte utilisateur."
            );
        }

        process.exitCode = 1;

    } finally {

        // Fermeture de l'interface de saisie
        if (rl) {

            rl.close();
        }

        // Fermeture de la connexion MongoDB
        await mongoose.disconnect();

        console.log(
            "Connexion MongoDB fermée."
        );
    }
}

// Exécution directe du script
if (require.main === module) {

    createAdmin().catch(() => {

        console.error(
            "Une erreur inattendue est survenue."
        );

        process.exitCode = 1;
    });
}