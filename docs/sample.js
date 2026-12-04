// Built-in sample so the demo works without uploading anything: a synthetic 3-page
// invoice plus refund policy. The demo labels it "sample-invoice-policy.pdf".
export const SAMPLE = [
  { page: 1, text: `ACME Components Pvt Ltd
302 Maker Chambers, Nariman Point, Mumbai 400021
Email: billing@acme-components.example
Phone: +91 22 4890 1122
Tax ID: 27AABCA1234F1Z5

INVOICE No: INV-2026-0417
Invoice date: March 3, 2026
Due date: April 2, 2026
Bill to: Raj Traders, 14 Hill Road, Bandra West, Mumbai 400050

Items: 40 units of copper lugs at 12.50 each, 15 metres of industrial cable at 220 per metre, and 2 junction boxes at 450 each.
Subtotal: Rs. 4,700.00
GST at 18%: Rs. 846.00
Total amount due: Rs. 5,546.00

Payment is by bank transfer to the account on file. Please quote the invoice number in the transfer note.` },
  { page: 2, text: `Terms of sale
Goods once sold are taken back only under the refund policy on page 3.
Warranty on junction boxes is 12 months from the invoice date and covers manufacturing defects only.
Delivery is free for orders above Rs. 10,000 within Mumbai; smaller orders pay a flat Rs. 250 delivery fee.
Late payments accrue interest at 1.5% per month from the due date.
Disputes are subject to Mumbai jurisdiction only.` },
  { page: 3, text: `Refund policy
You may request a refund within 30 days of delivery for unused goods in original packaging.
Damaged or incorrect items are replaced or refunded in full, including delivery fees.
Refunds are processed to the original payment method within 7 working days after the goods are received and inspected.
Custom-cut cable and other made-to-order items are not refundable.
To start a refund, email billing@acme-components.example with your invoice number and photos of the goods.` },
];
