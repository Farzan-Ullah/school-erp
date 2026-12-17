import swaggerJsdoc from 'swagger-jsdoc';

const options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Multi-Tenant SaaS School Management System API',
      version: '1.0.0',
      description:
        'Production-grade multi-tenant School ERP API supporting Nursery to Class 8, strict tenant isolation, RBAC, and SaaS platform administration.'
    },
    servers: [{ url: '/api/v1', description: 'API v1' }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      }
    }
  },
  apis: ['./src/modules/**/*.routes.js']
};

export const swaggerSpec = swaggerJsdoc(options);
