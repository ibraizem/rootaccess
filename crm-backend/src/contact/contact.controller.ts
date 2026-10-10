import { Controller, Post, Body } from '@nestjs/common';
import { ContactService } from './contact.service';
import { ContactDto } from './dto/contact.dto';
import { NewsletterDto } from './dto/newsletter.dto';

@Controller()
export class ContactController {
  constructor(private readonly contact: ContactService) {}

  @Post('contact')
  async submit(@Body() dto: ContactDto) {
    return this.contact.submit(dto);
  }

  @Post('newsletter/subscribe')
  async subscribe(@Body() dto: NewsletterDto) {
    return this.contact.subscribe(dto);
  }
}
