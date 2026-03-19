const express = require('express');
const userController = require('../controllers/userController');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

router.get('/', auth, authorize('admin', 'owner'), userController.listUsers);
router.post('/invite', auth, authorize('admin', 'owner'), userController.inviteUser);
router.patch('/:userId/role', auth, authorize('owner'), userController.updateUserRole);
router.delete('/:userId', auth, authorize('admin', 'owner'), userController.removeUser);

module.exports = router;