import { Router } from 'express';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireModule } from '../../middleware/requireModule.js';
import { validate } from '../../middleware/validate.js';
import { withTransaction } from '../../database/withTransaction.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { InventoryCategory } from './inventoryCategory.model.js';
import { InventoryItem } from './inventoryItem.model.js';
import { InventorySupplier } from './inventorySupplier.model.js';
import { InventoryPurchase } from './inventoryPurchase.model.js';
import { InventoryTransaction } from './inventoryTransaction.model.js';
import { seedDefaultInventoryCategories } from '../../services/schoolSeed.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendSuccess } from '../../utils/apiResponse.js';
import { badRequest, notFound } from '../../utils/AppError.js';

const router = Router();

const categorySchema = z.object({
  name: z.string().min(2).max(80),
  code: z.string().min(2).max(20),
  description: z.string().max(250).optional().default('')
});

const itemSchema = z.object({
  categoryId: z.string().min(12),
  name: z.string().min(2).max(100),
  sku: z.string().min(2).max(40),
  unit: z.enum(['pcs', 'box', 'kg', 'set', 'pack']).default('pcs'),
  currentStock: z.coerce.number().min(0).optional().default(0),
  minStockLevel: z.coerce.number().min(0).optional().default(5),
  unitCost: z.coerce.number().min(0).optional().default(0),
  location: z.string().max(80).optional().default('')
});

const supplierSchema = z.object({
  name: z.string().min(2).max(100),
  contactPerson: z.string().max(80).optional().default(''),
  phone: z.string().max(25).optional().default(''),
  email: z.string().email().optional().or(z.literal('')).default(''),
  address: z.string().max(250).optional().default('')
});

const purchaseSchema = z.object({
  supplierId: z.string().min(12),
  purchaseDate: z.coerce.date().optional(),
  notes: z.string().max(300).optional().default(''),
  items: z
    .array(
      z.object({
        itemId: z.string().min(12),
        quantity: z.coerce.number().int().positive(),
        unitCost: z.coerce.number().min(0)
      })
    )
    .min(1)
});

const transactionSchema = z.object({
  itemId: z.string().min(12),
  transactionType: z.enum(['stock_in', 'stock_out', 'adjustment']),
  quantity: z.coerce.number().positive(),
  issuedTo: z.string().max(100).optional().default(''),
  remarks: z.string().max(250).optional().default('')
});

router.use(requireActiveTenant, authenticateTenant);
router.use('/inventory', requireModule('inventory'));

router.get(
  '/inventory/categories',
  authorize('inventory:view'),
  asyncHandler(async (req, res) => {
    const items = await new TenantRepository(InventoryCategory, req.tenant._id).find({}, { sort: { name: 1 }, limit: 100 });
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/inventory/categories/seed-defaults',
  authorize('inventory:create'),
  asyncHandler(async (req, res) => {
    const result = await seedDefaultInventoryCategories(req.tenant._id);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Seeded ${result.createdCount} inventory categories`,
      data: result.items
    });
  })
);

router.post(
  '/inventory/categories',
  authorize('inventory:create'),
  validate({ body: categorySchema }),
  asyncHandler(async (req, res) => {
    const cat = await new TenantRepository(InventoryCategory, req.tenant._id).create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Category created', data: cat });
  })
);

router.get(
  '/inventory/suppliers',
  authorize('inventory:view'),
  asyncHandler(async (req, res) => {
    const items = await new TenantRepository(InventorySupplier, req.tenant._id).find({}, { sort: { name: 1 }, limit: 200 });
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/inventory/suppliers',
  authorize('inventory:create'),
  validate({ body: supplierSchema }),
  asyncHandler(async (req, res) => {
    const sup = await new TenantRepository(InventorySupplier, req.tenant._id).create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Supplier created', data: sup });
  })
);

router.get(
  '/inventory/items',
  authorize('inventory:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const filter = {};
    if (req.query.categoryId) filter.categoryId = req.query.categoryId;
    if (req.query.search) {
      filter.$or = [
        { name: { $regex: req.query.search, $options: 'i' } },
        { sku: { $regex: req.query.search, $options: 'i' } }
      ];
    }
    const result = await new TenantRepository(InventoryItem, req.tenant._id).paginate(filter, {
      page,
      limit,
      sort: { name: 1 },
      populate: { path: 'categoryId', select: 'name code' }
    });
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/inventory/items',
  authorize('inventory:create'),
  validate({ body: itemSchema }),
  asyncHandler(async (req, res) => {
    const cat = await new TenantRepository(InventoryCategory, req.tenant._id).findById(req.body.categoryId);
    if (!cat) throw notFound('Inventory category not found');

    const item = await withTransaction(async (session) => {
      const itemRepo = new TenantRepository(InventoryItem, req.tenant._id);
      const created = await itemRepo.create(req.body, session);
      if (created.currentStock > 0) {
        await new TenantRepository(InventoryTransaction, req.tenant._id).create(
          {
            itemId: created._id,
            transactionType: 'stock_in',
            quantityDelta: created.currentStock,
            previousStock: 0,
            newStock: created.currentStock,
            referenceType: 'manual_adjustment',
            remarks: 'Initial opening stock',
            performedBy: req.user._id
          },
          session
        );
      }
      return created;
    });

    return sendSuccess(res, { statusCode: 201, message: 'Item registered', data: item });
  })
);

router.patch(
  '/inventory/items/:id',
  authorize('inventory:update'),
  validate({ body: itemSchema.partial() }),
  asyncHandler(async (req, res) => {
    const updatePayload = { ...req.body };
    delete updatePayload.currentStock; // Stock must only change via InventoryTransaction!
    const updated = await new TenantRepository(InventoryItem, req.tenant._id).updateOneById(
      req.params.id,
      { $set: updatePayload }
    );
    if (!updated) throw notFound('Inventory item not found');
    return sendSuccess(res, { message: 'Item updated', data: updated });
  })
);

router.get(
  '/inventory/purchases',
  authorize('inventory:view'),
  asyncHandler(async (req, res) => {
    const items = await new TenantRepository(InventoryPurchase, req.tenant._id).find(
      {},
      {
        sort: { purchaseDate: -1 },
        limit: 100,
        populate: { path: 'supplierId', select: 'name phone' }
      }
    );
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/inventory/purchases',
  authorize('inventory:create'),
  validate({ body: purchaseSchema }),
  asyncHandler(async (req, res) => {
    const supplier = await new TenantRepository(InventorySupplier, req.tenant._id).findById(req.body.supplierId);
    if (!supplier) throw notFound('Supplier not found');

    const purchase = await withTransaction(async (session) => {
      const itemRepo = new TenantRepository(InventoryItem, req.tenant._id);
      const txRepo = new TenantRepository(InventoryTransaction, req.tenant._id);
      const purchaseRepo = new TenantRepository(InventoryPurchase, req.tenant._id);

      const lineItems = [];
      let totalAmount = 0;

      for (const line of req.body.items) {
        const item = await itemRepo.findById(line.itemId, { session });
        if (!item) throw notFound(`Inventory item ${line.itemId} not found`);
        const totalCost = Number((line.quantity * line.unitCost).toFixed(2));
        totalAmount += totalCost;
        lineItems.push({ itemId: item._id, quantity: line.quantity, unitCost: line.unitCost, totalCost });
      }

      const purchaseNumber = `PO-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const createdPurchase = await purchaseRepo.create(
        {
          purchaseNumber,
          supplierId: supplier._id,
          purchaseDate: req.body.purchaseDate || new Date(),
          items: lineItems,
          totalAmount: Number(totalAmount.toFixed(2)),
          notes: req.body.notes,
          createdBy: req.user._id
        },
        session
      );

      for (const line of lineItems) {
        const item = await itemRepo.findById(line.itemId, { session });
        const prev = item.currentStock;
        const next = prev + line.quantity;
        await itemRepo.updateOneById(
          item._id,
          { $set: { currentStock: next, unitCost: line.unitCost } },
          { session }
        );
        await txRepo.create(
          {
            itemId: item._id,
            transactionType: 'stock_in',
            quantityDelta: line.quantity,
            previousStock: prev,
            newStock: next,
            referenceType: 'purchase',
            referenceId: createdPurchase._id,
            remarks: `Purchase ${purchaseNumber}`,
            performedBy: req.user._id
          },
          session
        );
      }

      return createdPurchase;
    });

    return sendSuccess(res, { statusCode: 201, message: 'Purchase recorded and stock updated', data: purchase });
  })
);

router.get(
  '/inventory/transactions',
  authorize('inventory:view'),
  asyncHandler(async (req, res) => {
    const filter = req.query.itemId ? { itemId: req.query.itemId } : {};
    const items = await new TenantRepository(InventoryTransaction, req.tenant._id).find(filter, {
      sort: { createdAt: -1 },
      limit: 200,
      populate: { path: 'itemId', select: 'name sku unit' }
    });
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/inventory/transactions',
  authorize('inventory:update'),
  validate({ body: transactionSchema }),
  asyncHandler(async (req, res) => {
    const tx = await withTransaction(async (session) => {
      const itemRepo = new TenantRepository(InventoryItem, req.tenant._id);
      const item = await itemRepo.findById(req.body.itemId, { session });
      if (!item) throw notFound('Inventory item not found');

      const prev = item.currentStock;
      let delta = req.body.quantity;
      let next = prev;

      if (req.body.transactionType === 'stock_out') {
        if (req.body.quantity > prev) {
          throw badRequest(`Insufficient stock (${prev} available)`, null, 'INSUFFICIENT_STOCK');
        }
        delta = -req.body.quantity;
        next = prev - req.body.quantity;
      } else if (req.body.transactionType === 'stock_in') {
        next = prev + req.body.quantity;
      } else {
        // adjustment sets absolute stock level
        delta = req.body.quantity - prev;
        next = req.body.quantity;
      }

      await itemRepo.updateOneById(item._id, { $set: { currentStock: next } }, { session });

      return new TenantRepository(InventoryTransaction, req.tenant._id).create(
        {
          itemId: item._id,
          transactionType: req.body.transactionType,
          quantityDelta: delta,
          previousStock: prev,
          newStock: next,
          referenceType: req.body.transactionType === 'stock_out' ? 'issue' : 'manual_adjustment',
          issuedTo: req.body.issuedTo,
          remarks: req.body.remarks,
          performedBy: req.user._id
        },
        session
      );
    });

    return sendSuccess(res, { statusCode: 201, message: 'Stock transaction recorded', data: tx });
  })
);

router.get(
  '/inventory/low-stock',
  authorize('inventory:view'),
  asyncHandler(async (req, res) => {
    const items = await new TenantRepository(InventoryItem, req.tenant._id).find(
      { isActive: true, $expr: { $lte: ['$currentStock', '$minStockLevel'] } },
      { sort: { currentStock: 1 }, limit: 200, populate: { path: 'categoryId', select: 'name' } }
    );
    return sendSuccess(res, { data: items });
  })
);

router.get(
  '/inventory/stock-summary',
  authorize('inventory:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(InventoryItem, req.tenant._id);
    const [agg, lowStockCount] = await Promise.all([
      repo.aggregate([
        { $match: { isActive: true } },
        {
          $group: {
            _id: null,
            totalItems: { $sum: 1 },
            totalUnits: { $sum: '$currentStock' },
            totalValuation: { $sum: { $multiply: ['$currentStock', '$unitCost'] } }
          }
        }
      ]),
      repo.countDocuments({ isActive: true, $expr: { $lte: ['$currentStock', '$minStockLevel'] } })
    ]);
    return sendSuccess(res, {
      data: {
        totalItems: agg[0]?.totalItems || 0,
        totalUnits: agg[0]?.totalUnits || 0,
        totalValuation: Number((agg[0]?.totalValuation || 0).toFixed(2)),
        lowStockCount
      }
    });
  })
);

export default router;
