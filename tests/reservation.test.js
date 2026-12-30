
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const Reservation = require("../models/reservation");

// Données valides utilisées pour les tests
const validReservation = {
    catwayNumber: 1,
    clientName: "Jean Dupont",
    boatName: "Horizon",
    checkIn: new Date("2027-07-10T08:00:00Z"),
    checkOut: new Date("2027-07-15T08:00:00Z")
};

// Test 1 : réservation valide
test("Une réservation valide est acceptée", async () => {
    const reservation = new Reservation(validReservation);

    await assert.doesNotReject(reservation.validate());
});

// Test 2 : numéro obligatoire
test("Le numéro du catway est obligatoire", async () => {
    const reservation = new Reservation({
        ...validReservation,
        catwayNumber: undefined
    });

    await assert.rejects(
        reservation.validate(),
        /Le numéro du catway est obligatoire/
    );
});

// Test 3 : numéro égal à zéro
test("Un numéro de catway égal à zéro est refusé", async () => {
    const reservation = new Reservation({
        ...validReservation,
        catwayNumber: 0
    });

    await assert.rejects(
        reservation.validate(),
        /Le numéro doit être supérieur ou égal à 1/
    );
});

// Test 4 : numéro négatif
test("Un numéro de catway négatif est refusé", async () => {
    const reservation = new Reservation({
        ...validReservation,
        catwayNumber: -3
    });

    await assert.rejects(
        reservation.validate(),
        /Le numéro doit être supérieur ou égal à 1/
    );
});

// Test 5 : numéro décimal
test("Un numéro de catway décimal est refusé", async () => {
    const reservation = new Reservation({
        ...validReservation,
        catwayNumber: 2.5
    });

    await assert.rejects(
        reservation.validate(),
        /Le numéro du catway doit être un entier/
    );
});

// Test 6 : nom du client obligatoire
test("Le nom du client est obligatoire", async () => {
    const reservation = new Reservation({
        ...validReservation,
        clientName: undefined
    });

    await assert.rejects(
        reservation.validate(),
        /Le nom du client est obligatoire/
    );
});

// Test 7 : nom du client vide
test("Un nom de client vide est refusé", async () => {
    const reservation = new Reservation({
        ...validReservation,
        clientName: "   "
    });

    await assert.rejects(
        reservation.validate(),
        /Le nom du client est obligatoire/
    );
});

// Test 8 : nom du bateau obligatoire
test("Le nom du bateau est obligatoire", async () => {
    const reservation = new Reservation({
        ...validReservation,
        boatName: undefined
    });

    await assert.rejects(
        reservation.validate(),
        /Le nom du bateau est obligatoire/
    );
});

// Test 9 : nom du bateau vide
test("Un nom de bateau vide est refusé", async () => {
    const reservation = new Reservation({
        ...validReservation,
        boatName: "   "
    });

    await assert.rejects(
        reservation.validate(),
        /Le nom du bateau est obligatoire/
    );
});

// Test 10 : date de début obligatoire
test("La date de début est obligatoire", async () => {
    const reservation = new Reservation({
        ...validReservation,
        checkIn: undefined
    });

    await assert.rejects(
        reservation.validate(),
        /La date de début est obligatoire/
    );
});

// Test 11 : date de fin obligatoire
test("La date de fin est obligatoire", async () => {
    const reservation = new Reservation({
        ...validReservation,
        checkOut: undefined
    });

    await assert.rejects(
        reservation.validate(),
        /La date de fin est obligatoire/
    );
});

// Test 12 : date de fin antérieure
test("Une date de fin antérieure au début est refusée", async () => {
    const reservation = new Reservation({
        ...validReservation,
        checkOut: new Date("2027-07-05T08:00:00Z")
    });

    await assert.rejects(
        reservation.validate(),
        /La date de fin doit être postérieure à la date de début/
    );
});

// Test 13 : dates identiques
test("Des dates de début et de fin identiques sont refusées", async () => {
    const reservation = new Reservation({
        ...validReservation,
        checkOut: validReservation.checkIn
    });

    await assert.rejects(
        reservation.validate(),
        /La date de fin doit être postérieure à la date de début/
    );
});

// Test 14 : date de début invalide
test("Une date de début invalide est refusée", async () => {
    const reservation = new Reservation({
        ...validReservation,
        checkIn: "date-invalide"
    });

    await assert.rejects(reservation.validate(), (error) => {
        assert.equal(error.errors.checkIn.name, "CastError");
        return true;
    });
});

// Test 15 : date de fin invalide
test("Une date de fin invalide est refusée", async () => {
    const reservation = new Reservation({
        ...validReservation,
        checkOut: "date-invalide"
    });

    await assert.rejects(reservation.validate(), (error) => {
        assert.equal(error.errors.checkOut.name, "CastError");
        return true;
    });
});

// Test 16 : suppression des espaces inutiles
test("Les espaces inutiles sont supprimés", async () => {
    const reservation = new Reservation({
        ...validReservation,
        clientName: "  Jean Dupont  ",
        boatName: "  Horizon  "
    });

    await reservation.validate();

    assert.equal(reservation.clientName, "Jean Dupont");
    assert.equal(reservation.boatName, "Horizon");
});

// Test 17 : conversion des chaînes en dates
test("Les chaînes ISO valides sont converties en dates", async () => {
    const reservation = new Reservation({
        ...validReservation,
        checkIn: "2027-07-10T08:00:00Z",
        checkOut: "2027-07-15T08:00:00Z"
    });

    await reservation.validate();

    assert.ok(reservation.checkIn instanceof Date);
    assert.ok(reservation.checkOut instanceof Date);
});
