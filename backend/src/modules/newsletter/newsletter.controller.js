const newsletters = require('./newsletter.queries');

const NewsletterController = {
    async getAllNewsletters(req, res) {
        try {
            const newslettersData = await newsletters.getAllNewsletters();
            res.status(200).json(newslettersData);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    },

    async getNewsletterById(req, res) {
        try {
            const { id } = req.params;
            const newsletterData = await newsletters.getNewsletterById(id);
            if (!newsletterData) {
                return res.status(404).json({ error: 'Newsletter not found' });
            }
            res.status(200).json(newsletterData);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    },

    async applyNewsletter(req, res) {
        try {
            const { email, name } = req.body;
            const newNewsletterId = await newsletters.applyNewsletter({ email, name });
            res.status(201).json({ id: newNewsletterId });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    },
    async unsubscribeNewsletter(req, res) {
        try {
            const { id } = req.params;
            await newsletters.unsubscribeNewsletter(id);
            res.status(200).json({ message: 'Unsubscribed successfully' });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    }
};