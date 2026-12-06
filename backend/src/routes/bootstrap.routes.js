const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authenticateToken } = require('../middleware/auth');

// GET /api/v1/bootstrap - Preload all core hospital datasets in a single request
router.get('/', authenticateToken, async (req, res) => {
  try {
    const [
      patients,
      doctors,
      departments,
      appointments,
      medicines,
      labOrders,
      bills,
      wards
    ] = await Promise.all([
      prisma.patient.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          appointments: {
            orderBy: { startAt: 'desc' },
            take: 1,
            include: { doctor: { include: { user: true, department: true } } }
          },
          bills: { orderBy: { createdAt: 'desc' }, take: 1 }
        }
      }),
      prisma.doctor.findMany({
        include: {
          user: { select: { id: true, name: true, email: true, isActive: true } },
          department: true
        }
      }),
      prisma.department.findMany({
        include: { _count: { select: { doctors: true } } }
      }),
      prisma.appointment.findMany({
        orderBy: { startAt: 'asc' },
        include: {
          patient: true,
          doctor: { include: { user: true, department: true } }
        }
      }),
      prisma.medicine.findMany({
        include: { batches: { orderBy: { expiryDate: 'asc' } } }
      }),
      prisma.labOrder.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          patient: true,
          doctor: { include: { user: true } },
          results: true
        }
      }),
      prisma.bill.findMany({
        orderBy: { createdAt: 'desc' },
        include: { patient: true, items: true, payments: true }
      }),
      prisma.ward.findMany({
        include: {
          beds: {
            include: {
              admissions: {
                where: { status: 'ACTIVE' },
                include: { patient: true }
              }
            }
          }
        }
      })
    ]);

    // Enrich medicines with stock flags matching /medicines route
    const now = new Date();
    const nearExpiryThreshold = new Date(now.getTime() + 90 * 24 * 3600 * 1000);
    const enrichedMedicines = medicines.map(med => {
      const totalStock = med.batches.reduce((sum, b) => sum + b.quantity, 0);
      return {
        ...med,
        totalStock,
        isLowStock: totalStock <= med.reorderLevel,
        hasNearExpiry: med.batches.some(b => b.quantity > 0 && new Date(b.expiryDate) <= nearExpiryThreshold)
      };
    });

    res.json({
      success: true,
      data: {
        patients,
        doctors,
        departments,
        appointments,
        medicines: enrichedMedicines,
        labOrders,
        bills,
        wards
      }
    });
  } catch (error) {
    console.error('Bootstrap preload error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
