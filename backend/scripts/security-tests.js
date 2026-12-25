const assert = require('assert');
const crypto = require('crypto');

process.env.RAZORPAY_KEY_ID = 'test_key';
process.env.RAZORPAY_KEY_SECRET = 'test_secret';

// Fake only the edges: Razorpay's API and the two database writes
const order = { amount: 19900, notes: { userId: 'user-1', plan: 'Pro', billing: 'monthly' } };
require.cache[require.resolve('razorpay')] = {
  exports: class { orders = { fetch: async () => order }; }
};
const Payment = require('../models/Payment');
const User = require('../authentication/User');
const { verifyPayment } = require('../paymentController');
const { getEffectivePlan } = require('../middleware/planLimits');

let savedPayment;
let savedPlan;
Payment.create = async (doc) => { savedPayment = doc; };
User.findByIdAndUpdate = async (id, update) => { savedPlan = update.plan; };

const verify = async (userId, body) => {
  savedPayment = savedPlan = undefined;
  let status = 200;
  const res = { status(code) { status = code; return this; }, json() {} };
  await verifyPayment({ user: { id: userId }, body }, res);
  return status;
};

const run = async () => {
  const signature = crypto.createHmac('sha256', 'test_secret').update('order_1|pay_1').digest('hex');
  const body = { razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1', razorpay_signature: signature };

  // Plan and amount sent by the browser are ignored
  assert.equal(await verify('user-1', { ...body, plan: 'Enterprise', amount: 1 }), 200);
  assert.equal(savedPlan, 'Pro');
  assert.equal(savedPayment.amount, 199);

  assert.equal(await verify('user-2', body), 403);
  assert.equal(savedPlan, undefined);
  assert.equal(await verify('user-1', { ...body, razorpay_signature: 'x'.repeat(64) }), 400);
  assert.equal(await verify('user-1', { ...body, razorpay_signature: { $ne: '' } }), 400);
  assert.equal(savedPlan, undefined);

  const past = new Date(Date.now() - 1000);
  const future = new Date(Date.now() + 60000);
  assert.equal(getEffectivePlan({ plan: 'Pro', planEndDate: past }), 'Basic');
  assert.equal(getEffectivePlan({ plan: 'Pro', planEndDate: future }), 'Pro');
  assert.equal(getEffectivePlan({ plan: 'Pro', planEndDate: null }), 'Pro');

  console.log('Security tests passed');
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
