const UsageRecord = require('../models/UsageRecord');
const logger = require('../config/logger');

exports.getAggregatedReport = async (req, res) => {
  try {
    const { metric, interval = 'day', startDate, endDate } = req.query;

    // Build date range
    const end = endDate ? new Date(endDate) : new Date();
    const start = startDate ? new Date(startDate) : new Date(end);
    if (!startDate) {
      start.setDate(start.getDate() - 30); // Default to last 30 days
    }

    // Determine date grouping format based on interval
    let dateFormat;
    switch (interval) {
      case 'day':
        dateFormat = { $dateToString: { format: '%Y-%m-%d', date: '$recordedAt' } };
        break;
      case 'week':
        dateFormat = { 
          $dateToString: { 
            format: '%Y-%U', 
            date: '$recordedAt' 
          } 
        };
        break;
      case 'month':
        dateFormat = { $dateToString: { format: '%Y-%m', date: '$recordedAt' } };
        break;
      default:
        dateFormat = { $dateToString: { format: '%Y-%m-%d', date: '$recordedAt' } };
    }

    // Aggregation pipeline
    const pipeline = [
      {
        $match: {
          tenantId: req.user.tenantId,
          recordedAt: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: {
            date: dateFormat,
            metric: '$metric',
          },
          total: { $sum: '$value' },
          count: { $sum: 1 },
        },
      },
      {
        $sort: { '_id.date': 1 },
      },
    ];

    // Add metric filter if specified
    if (metric) {
      pipeline[0].$match.metric = metric;
    }

    const results = await UsageRecord.aggregate(pipeline);

    // Format results
    const formattedResults = {};
    results.forEach(result => {
      const metric = result._id.metric;
      if (!formattedResults[metric]) {
        formattedResults[metric] = [];
      }
      formattedResults[metric].push({
        date: result._id.date,
        total: result.total,
        count: result.count,
      });
    });

    res.json({
      period: {
        start,
        end,
        interval,
      },
      metrics: formattedResults,
    });
  } catch (error) {
    logger.error('Error generating usage report:', error);
    res.status(500).json({ error: 'Failed to generate usage report' });
  }
};