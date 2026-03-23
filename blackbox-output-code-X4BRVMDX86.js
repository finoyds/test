const express = require('express');
const pool = require('../models/database');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const mercadopago = require('mercadopago');
const router = express.Router();

mercadopago.configure({
  access_token: process.env.MERCADOPAGO_ACCESS_TOKEN
});

// Crear orden de reparación
router.post('/ordenes', async (req, res) => {
  const { cliente, telefono, marca, modelo, problema, servicios, total } = req.body;
  
  try {
    const result = await pool.query(
      `INSERT INTO ordenes (cliente, telefono, marca, modelo, problema, servicios, total, estado) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pendiente') RETURNING *`,
      [cliente, telefono, marca, modelo, problema, JSON.stringify(servicios), total]
    );
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Pago con Stripe
router.post('/pagar/stripe', async (req, res) => {
  const { amount, orderId } = req.body;
  
  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount: amount * 100, // en centavos
      currency: 'cop',
      metadata: { orderId }
    });
    
    res.json({ clientSecret: paymentIntent.client_secret });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Pago con MercadoPago
router.post('/pagar/mercadopago', async (req, res) => {
  const { amount, orderId, cliente_email } = req.body;
  
  try {
    const preference = {
      items: [{
        title: 'Reparación de móvil',
        unit_price: amount,
        quantity: 1,
      }],
      payer: { email: cliente_email },
      back_urls: {
        success: 'http://localhost:3000/pago-exitoso',
        failure: 'http://localhost:3000/pago-fallido',
        pending: 'http://localhost:3000/pago-pendiente'
      },
      auto_return: 'approved',
      metadata: { orderId }
    };
    
    const response = await mercadopago.preferences.create(preference);
    res.json({ init_point: response.body.init_point });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;