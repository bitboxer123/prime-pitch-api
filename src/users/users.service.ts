import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository } from 'typeorm';
import { User } from './user.entity';
import { UserRole, UserStatus } from './user.enums';
import { normalizeEmail } from './user.mapper';

type CreateUserData = {
  email: string;
  passwordHash: string;
  displayName: string;
  role?: UserRole;
  status?: UserStatus;
  emailVerifiedAt?: Date | null;
};

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly repository: Repository<User>) {}

  private repo(manager?: EntityManager) {
    return manager ? manager.getRepository(User) : this.repository;
  }

  findById(id: string, manager?: EntityManager): Promise<User | null> {
    return this.repo(manager).findOne({ where: { id } });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.repository.findOne({ where: { email: normalizeEmail(email) } });
  }

  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.repository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email: normalizeEmail(email) })
      .getOne();
  }

  async create(data: CreateUserData, manager?: EntityManager): Promise<User> {
    const repository = this.repo(manager);
    const user = repository.create({
      email: normalizeEmail(data.email),
      passwordHash: data.passwordHash,
      displayName: data.displayName.trim(),
      role: data.role ?? UserRole.User,
      status: data.status ?? UserStatus.Pending,
      emailVerifiedAt: data.emailVerifiedAt ?? null,
      passwordChangedAt: new Date(),
    });
    return repository.save(user);
  }

  async markEmailVerified(id: string, manager?: EntityManager): Promise<void> {
    await this.repo(manager)
      .createQueryBuilder()
      .update(User)
      .set({ emailVerifiedAt: () => 'now()', status: UserStatus.Active })
      .where('id = :id AND status = :pending', { id, pending: UserStatus.Pending })
      .execute();
  }

  async updatePassword(id: string, passwordHash: string, manager?: EntityManager): Promise<void> {
    await this.repo(manager).update({ id }, { passwordHash, passwordChangedAt: new Date() });
  }

  async setRole(id: string, role: UserRole): Promise<void> {
    await this.repository.update({ id }, { role });
  }

  async setStatus(id: string, status: UserStatus): Promise<void> {
    await this.repository.update({ id }, { status });
  }

  list(): Promise<User[]> {
    return this.repository.find({ order: { createdAt: 'DESC' } });
  }

  countByRole(role: UserRole): Promise<number> {
    return this.repository.count({ where: { role } });
  }
}
