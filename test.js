const { renderIntroEmail } = require('./templates/emailLayout');

async function test() {
    try {
        const { html, subject } = await renderIntroEmail("John", "john@test.com", "http://localhost:4000", "HOT");
        require('fs').writeFileSync('./test-email.html', html);
        console.log(`HTML generated successfully! Dynamic Subject: "${subject}". Saved to test-email.html.`);
    } catch (e) {
        console.error(e);
    }
}
test();
